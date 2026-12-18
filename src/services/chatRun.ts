import { kindOf, messagesOf, overridesOf, useChatStore } from "../stores/chatStore";
import { COMPUTE_TARGETS, defaultSettings, useModelStore } from "../stores/modelStore";
import type {
  ChatSettings,
  Message,
  ModelLoadParams,
  StoredModelSettings,
  SystemPromptBlock,
  ToolDefinition,
} from "../types";
import { chatErrorContent } from "../utils/chatError";
import { applyChatOverrides } from "../utils/chatOverrides";
import { latestSummary, systemPromptWithSummary } from "../utils/compaction";
import { contextMessagesOf } from "../utils/contextMessages";
import { withDispatchSampling, withDispatchWindow } from "../utils/dispatchSampling";
import {
  chatSettingsFor,
  contextWindowFor,
  engineOf,
  hasFixedContext,
  modelSettingsKey,
  resolveLoadParams,
} from "../utils/modelSettings";
import { composeSystemPrompt, knownBlocks, withSystemBlocks } from "../utils/systemPrompt";
import { toast } from "../utils/toast";
import { isReplyMessage } from "../utils/toolRecords";
import * as db from "./database";
import * as geniex from "./geniex";
import { acquireShared, releaseShared } from "./serverLease";
import * as systemService from "./system";

/** Everything one request needs from the active model and the chat. */
export interface ModelRun {
  /** The active model, or null when none is loaded. */
  modelId: string | null;
  /** Sampling and load settings of the request. The system prompt is added per request. */
  settings: ChatSettings;
  /** The load parameters alone. The summary call repeats them so the model is not reloaded. */
  load: ModelLoadParams;
  systemBlocks: SystemPromptBlock[];
  /** The window the chat shows for the model, in tokens. Null when it is not known. */
  contextWindow: number | null;
}

/** A request that failed. `reply` is the partial reply it produced before failing, if any. */
export interface SendFailure {
  error: string;
  reply?: Message;
}

/** Last message in a session, read from the store. */
function lastMessageOf(sessionId: string): Message | undefined {
  const messages = messagesOf(sessionId);
  return messages[messages.length - 1];
}

/** The saved settings and native context of a model. Defaults when there is no model or they cannot be read. */
async function savedSettingsFor(
  key: string | null,
): Promise<{ saved: Partial<StoredModelSettings>; nativeContext: number | null }> {
  if (!key) return { saved: {}, nativeContext: null };
  try {
    return {
      saved: await db.loadModelSettings(key),
      nativeContext: await db.loadNativeContext(key),
    };
  } catch {
    return { saved: {}, nativeContext: null };
  }
}

/**
 * The model, its settings and the chat's overrides, resolved the same way for every request of a send. The order is
 * the model's saved settings, then the Dispatch profile (Dispatch conversations only: its sampling, and its context
 * window in `nctx`, see `withDispatchWindow`), then the conversation's own overrides.
 */
export async function resolveModelRun(sessionId: string): Promise<ModelRun> {
  const modelId = useModelStore.getState().activeModelId;
  const key = modelId ? modelSettingsKey(modelId) : null;
  const { saved, nativeContext } = await savedSettingsFor(key);
  const model = key
    ? useModelStore.getState().models.find((m) => modelSettingsKey(m.name) === key)
    : undefined;
  const engine = engineOf(model);
  const compute = useModelStore.getState().compute;
  const profile = kindOf(sessionId) === "dispatch" ? await db.loadDispatchSampling() : null;
  // The window a load uses: a QAIRT model's is fixed, so the Dispatch window never replaces it.
  const windowed = profile
    ? withDispatchWindow(saved, profile, nativeContext, hasFixedContext(engine))
    : saved;
  const modelSettings = withSystemBlocks({ ...defaultSettings, ...windowed });
  const sampled = profile ? withDispatchSampling(modelSettings, profile) : modelSettings;
  // The chat's own overrides replace the model's settings for this conversation.
  const stored = applyChatOverrides(sampled, overridesOf(sessionId));
  return {
    modelId,
    settings: chatSettingsFor(stored, engine, compute, nativeContext),
    load: resolveLoadParams(stored, engine, compute, nativeContext),
    systemBlocks: knownBlocks(stored.systemBlocks ?? []),
    contextWindow: contextWindowFor(windowed, nativeContext),
  };
}

/**
 * Records the window and the compute target a request loads the model with. The server reloads the model when a
 * request's load parameters differ (a Dispatch window differs from a chat's, and a compute target picked in the
 * header applies on the next message), so what the shell shows follows the request. A request without a value leaves
 * it as it is.
 */
export function noteLoadedWindow(load: ModelLoadParams): void {
  const store = useModelStore.getState();
  if (load.nctx !== undefined) store.setLoadedContext(load.nctx);
  const compute = COMPUTE_TARGETS.find((c) => c === load.compute);
  if (compute) store.setLoadedCompute(compute);
}

/**
 * The settings of one request: the run's settings with the system prompt. The prompt is composed from
 * the model's blocks, with the newest summary of the conversation as its own block. The date and the
 * system details are not in the prompt: the model asks for them with the `system_info` tool.
 */
async function requestSettingsFor(sessionId: string, run: ModelRun): Promise<ChatSettings> {
  const composed = await composeSystemPrompt(run.systemBlocks, {
    readFile: systemService.readTextFile,
  });
  if (composed.skipped.length > 0) {
    toast.info(
      "Attached file skipped",
      `Could not read ${composed.skipped.join(", ")}. The reply uses the rest of the system prompt.`,
    );
  }
  const summary = latestSummary(contextMessagesOf(messagesOf(sessionId)))?.content ?? null;
  return { ...run.settings, systemPrompt: systemPromptWithSummary(composed.prompt, summary) };
}

/**
 * Longest wait for a stream's `chat-done` after its request resolved. The event normally arrives first;
 * this only keeps a missing event from holding the send open.
 */
const STREAM_END_WAIT_MS = 5000;

/**
 * Resolves once the stream is no longer the active one, which `chat-done` causes. The request's result
 * and the stream's events travel separately, so the reply is only complete after this.
 */
function waitForStreamEnd(streamId: string): Promise<void> {
  return new Promise((resolve) => {
    const isActive = () => useChatStore.getState().activeStream?.streamId === streamId;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe: (() => void) | undefined;
    const finish = () => {
      unsubscribe?.();
      clearTimeout(timer);
      resolve();
    };
    if (!isActive()) {
      finish();
      return;
    }
    unsubscribe = useChatStore.subscribe(() => {
      if (!isActive()) finish();
    });
    timer = setTimeout(finish, STREAM_END_WAIT_MS);
  });
}

/**
 * Sends one request and streams its reply into the conversation. `tools` (optional) offers tool
 * definitions to the model. Resolves with null on success, or with the failure (the partial reply is
 * saved first).
 *
 * The request holds the GenieX server shared, so a tool swap that stops the server waits for it. While a swap holds
 * the server the send waits (its conversation shows the wait); `isStopped` ends the wait, with no request and no
 * failure. The lease is released before this returns, so a tool call that follows runs without holding it.
 */
export async function streamReply(
  sessionId: string,
  history: geniex.ChatMessage[],
  run: ModelRun,
  tools?: ToolDefinition[],
  isStopped: () => boolean = () => false,
): Promise<SendFailure | null> {
  const leased = await acquireShared(sessionId, isStopped);
  if (!leased) return null;
  try {
    return await streamOnServer(sessionId, history, run, tools);
  } finally {
    releaseShared();
  }
}

/** The request itself, once the server is held shared. See `streamReply`. */
async function streamOnServer(
  sessionId: string,
  history: geniex.ChatMessage[],
  run: ModelRun,
  tools?: ToolDefinition[],
): Promise<SendFailure | null> {
  const chat = useChatStore.getState();
  chat.setStreaming(true);
  chat.setLastSendTime(Date.now());
  const streamId = crypto.randomUUID();
  chat.setActiveStream({ streamId, sessionId });
  // A reply has started only if a message newer than this one appears during the send.
  const priorLastId = lastMessageOf(sessionId)?.id;

  try {
    const settings = await requestSettingsFor(sessionId, run);
    // The reply records the compute target it was generated on.
    chat.setActiveStream({ streamId, sessionId, compute: settings.compute });
    noteLoadedWindow(run.load);
    await geniex.chatCompletion(
      history,
      settings,
      streamId,
      run.modelId ?? undefined,
      geniex.serverBaseUrl(useModelStore.getState().serverPort),
      tools,
    );
    await waitForStreamEnd(streamId);
    return null;
  } catch (err) {
    console.error("Chat completion failed:", err);
    const error = String(err);
    // The reply in progress, if this send produced one. Its partial text is saved so the error has a stored parent.
    const last = lastMessageOf(sessionId);
    const reply = last && isReplyMessage(last) && last.id !== priorLastId ? last : undefined;
    // The partial reply is stored before the stream ends, as a final reply is (see `useChatStream`). The flags
    // clear in the finally, so a failed save still ends the stream.
    try {
      if (reply) await db.saveMessage(sessionId, reply).catch(() => {});
    } finally {
      useChatStore.getState().setActiveStream(null);
      useChatStore.getState().setStreaming(false);
    }
    return { error, reply };
  }
}

/**
 * Shows a failed send in the chat, as an error line, and stores it so a reload restores it. The error
 * stays out of `messages`, so it is not stored twice.
 */
export function showChatError(sessionId: string, failure: SendFailure): void {
  toast.error("Reply failed", failure.error);
  const timestamp = Date.now();
  const errorMsg: Message = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: chatErrorContent(failure.error),
    timestamp,
    isError: true,
  };
  useChatStore.getState().addMessage(sessionId, errorMsg);
  db.saveChatError(sessionId, {
    id: errorMsg.id,
    messageId: failure.reply?.id ?? null,
    error: failure.error,
    timestamp,
  }).catch(() => {});
}
