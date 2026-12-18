import { ensureMessagesLoaded, messagesOf, overridesOf, useChatStore } from "../stores/chatStore";
import { useModelStore } from "../stores/modelStore";
import type { AttachmentKind, Message, ToolDefinition } from "../types";
import type { PendingAttachment } from "../utils/attachments";
import { attachmentRef, sendRefusals } from "../utils/attachments";
import { isContextOverflow } from "../utils/chatError";
import { canRemoveFrom } from "../utils/compaction";
import { effectiveCompaction } from "../utils/compactionSettings";
import { compactionDue, requestOverheadTokens } from "../utils/compactionTrigger";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";
import { type SummaryOutcome, summariseBeforePrompt } from "./chatCompaction";
import { modelChangeLine, saveSystemLine, sendTargetFor } from "./chatEvents";
import { historyFor, type RequestHistory, warnUnavailable } from "./chatHistory";
import {
  type ModelRun,
  resolveModelRun,
  type SendFailure,
  showChatError,
  streamReply,
} from "./chatRun";
import { getCompactionSettings } from "./compaction";
import * as db from "./database";
import type { ChatMessage } from "./geniex";
import { loadModelCapabilities } from "./models";
import { beginToolRun, isStopped, runToolRounds, toolsForRun } from "./toolLoop";
import { historyOptionsFor, readableKindsIn } from "./transcribeInput";

/**
 * True when the active model may take these files. The model may have changed since the files were
 * attached, so its current scan result is checked. Otherwise a toast names why each cannot go.
 */
async function modelTakesFiles(
  sessionId: string,
  files: { kind: AttachmentKind; name: string }[],
): Promise<boolean> {
  if (files.length === 0) return true;
  const modelName = useModelStore.getState().activeModelId;
  const entries = modelName ? await loadModelCapabilities(modelName).catch(() => []) : null;
  const reasons = sendRefusals(files, entries, readableKindsIn(sessionId));
  if (reasons.length === 0) return true;
  toast.error("The model cannot take these files", reasons.join(" "));
  return false;
}

/**
 * Reads the conversation's messages before a send or a retry works on them. A read that fails is shown as a toast, and
 * nothing is sent.
 */
async function messagesReadyFor(sessionId: string): Promise<boolean> {
  try {
    await ensureMessagesLoaded(sessionId);
    return true;
  } catch (err) {
    toast.error("Message not sent", errorMessage(err));
    return false;
  }
}

/**
 * The history for a prompt about to be added. Built before the input is cleared, so a missing file
 * leaves the message in the box. Null when the prompt is not to be sent (the reason is shown).
 */
async function historyForNewPrompt(
  sessionId: string,
  prompt: Message,
  files: PendingAttachment[],
): Promise<ChatMessage[] | null> {
  // Every file in the chat goes to the model on each turn, so all of them are checked.
  const sent = [...messagesOf(sessionId), prompt];
  if (
    !(await modelTakesFiles(
      sessionId,
      sent.flatMap((m) => m.attachments ?? []),
    ))
  )
    return null;
  try {
    const options = await historyOptionsFor(sessionId, useModelStore.getState().activeModelId);
    const built = await historyFor(sent, { messageId: prompt.id, files }, options);
    if (built.unavailable.length > 0) warnUnavailable(built.unavailable);
    return built.history;
  } catch (err) {
    toast.error("Message not sent", String(err));
    return null;
  }
}

/** The user's message as the composer sends it: its text, and the files it carries (none, for a quick reply). */
export function userPrompt(content: string, files: PendingAttachment[]): Message {
  return {
    id: crypto.randomUUID(),
    role: "user",
    content,
    timestamp: Date.now(),
    attachments: files.length > 0 ? files.map(attachmentRef) : undefined,
  };
}

/**
 * Sends a new message to a chat: the history is built first, so a file that cannot be sent keeps the message out.
 * `onAccepted` runs once the history is ready, before the message is recorded (the composer clears its draft there).
 * Resolves to false when the message was not sent; the reason is shown.
 */
export async function submitPrompt(
  sessionId: string,
  prompt: Message,
  files: PendingAttachment[],
  onAccepted?: () => void,
): Promise<boolean> {
  if (!(await messagesReadyFor(sessionId))) return false;
  const history = await historyForNewPrompt(sessionId, prompt, files);
  if (!history) return false;
  onAccepted?.();
  await recordPrompt(sessionId, prompt);
  await sendPrompt(sessionId, prompt, history, files);
  return true;
}

/**
 * Adds a prompt to the conversation and stores it. A change of model or compute target since the last
 * reply is shown as a line before the prompt.
 */
async function recordPrompt(sessionId: string, prompt: Message): Promise<void> {
  const modelId = useModelStore.getState().activeModelId;
  if (modelId) {
    const line = modelChangeLine(messagesOf(sessionId), await sendTargetFor(modelId), prompt);
    if (line) saveSystemLine(sessionId, line, null);
  }
  useChatStore.getState().addMessage(sessionId, prompt);
  // The conversation is stored with its first prompt, so its row must exist before the message.
  const stored = useChatStore.getState().sessions.find((s) => s.id === sessionId);
  if (stored) await db.saveSession(stored).catch(() => {});
  await db.saveMessage(sessionId, prompt).catch(() => {});
}

/** The history sent after a summary: the prompt alone, since the summary stands for everything before it. */
async function promptOnlyHistory(
  sessionId: string,
  modelId: string | null,
  prompt: Message,
  freshFiles?: PendingAttachment[],
): Promise<ChatMessage[]> {
  const fresh = freshFiles ? { messageId: prompt.id, files: freshFiles } : undefined;
  const options = await historyOptionsFor(sessionId, modelId);
  const built = await historyFor([prompt], fresh, options);
  if (built.unavailable.length > 0) warnUnavailable(built.unavailable);
  return built.history;
}

/** Tells the user a summary was tried and failed. Other outcomes are either silent or reported where they happen. */
function reportFailedSummary(outcome: SummaryOutcome): void {
  if (outcome.status === "failed") toast.error("Summary failed", outcome.reason);
}

/**
 * The summary before a prompt that reached the threshold. Resolves with the history to send, or null
 * when the user stopped the summary (the prompt is then not sent at all).
 */
async function summaryForThreshold(
  sessionId: string,
  prompt: Message,
  history: ChatMessage[],
  freshFiles: PendingAttachment[] | undefined,
  run: ModelRun,
): Promise<ChatMessage[] | null> {
  const outcome = await summariseBeforePrompt(sessionId, prompt, run);
  if (outcome.status === "cancelled") {
    toast.info(
      "Summary stopped",
      "The message was not sent. It stays in the chat without a reply.",
    );
    return null;
  }
  if (outcome.status === "done")
    return promptOnlyHistory(sessionId, run.modelId, prompt, freshFiles);
  // Failed or nothing to summarise: the prompt goes with the history as it was.
  reportFailedSummary(outcome);
  return history;
}

/**
 * One reply and the tool rounds it starts. The request offers the tools that are on (`tools`); when it succeeds,
 * the calls it made are run and answered. Resolves with the failure to show, or null.
 */
async function replyWithTools(
  sessionId: string,
  history: ChatMessage[],
  run: ModelRun,
  tools: ToolDefinition[] | undefined,
): Promise<SendFailure | null> {
  beginToolRun(sessionId);
  const failure = await streamReply(sessionId, history, run, tools, () => isStopped(sessionId));
  if (failure) return failure;
  return runToolRounds(sessionId, run);
}

/**
 * After the server refused the prompt as too long: summarises the history before it and sends the
 * prompt once more. Resolves with the failure to show, or null when the retry went through.
 */
async function retryAfterOverflow(
  sessionId: string,
  prompt: Message,
  freshFiles: PendingAttachment[] | undefined,
  run: ModelRun,
  tools: ToolDefinition[] | undefined,
  failure: SendFailure,
): Promise<SendFailure | null> {
  const outcome = await summariseBeforePrompt(sessionId, prompt, run);
  if (outcome.status === "done") {
    const history = await promptOnlyHistory(sessionId, run.modelId, prompt, freshFiles);
    return replyWithTools(sessionId, history, run, tools);
  }
  if (outcome.status === "cancelled") {
    toast.info("Summary stopped", "The message was not sent again.");
  }
  reportFailedSummary(outcome);
  return failure;
}

/**
 * Sends a prompt that is already stored in the conversation, with its history. With compaction on for
 * this chat (its own setting, else the app's), the conversation is summarised first when the context
 * reaches the chat's threshold, and once more if the server refuses the prompt as too long. With
 * compaction off, a send is one request and the tool rounds it starts.
 */
async function sendPrompt(
  sessionId: string,
  prompt: Message,
  history: ChatMessage[],
  freshFiles?: PendingAttachment[],
): Promise<void> {
  try {
    const run = await resolveModelRun(sessionId);
    const compaction = effectiveCompaction(await getCompactionSettings(), overridesOf(sessionId));
    const tools = await toolsForRun(sessionId, run);

    let toSend: ChatMessage[] | null = history;
    if (
      compactionDue({
        enabled: compaction.enabled,
        thresholdPercent: compaction.thresholdPercent,
        messages: messagesOf(sessionId),
        prompt,
        windowTokens: run.contextWindow,
        overheadTokens: requestOverheadTokens({ systemBlocks: run.systemBlocks, tools }),
      })
    ) {
      toSend = await summaryForThreshold(sessionId, prompt, history, freshFiles, run);
      if (toSend === null) return;
    }

    const failure = await replyWithTools(sessionId, toSend, run, tools);
    if (!failure) return;
    if (compaction.enabled && isContextOverflow(failure.error)) {
      const remaining = await retryAfterOverflow(
        sessionId,
        prompt,
        freshFiles,
        run,
        tools,
        failure,
      );
      if (remaining) showChatError(sessionId, remaining);
      return;
    }
    showChatError(sessionId, failure);
  } catch (err) {
    showChatError(sessionId, { error: String(err) });
  }
}

/**
 * Sends a user message again, with the history up to it. Files are read again before anything is
 * removed, so a missing file stops the retry with the chat unchanged. Everything after the message is
 * removed, unless a summary covers it: then the retry stops with the chat unchanged.
 */
export async function retryPrompt(sessionId: string, messageId: string): Promise<void> {
  if (!(await messagesReadyFor(sessionId))) return;
  const upToRetry = messagesUpTo(sessionId, messageId);
  if (upToRetry.length === 0) return;
  if (
    !(await modelTakesFiles(
      sessionId,
      upToRetry.flatMap((m) => m.attachments ?? []),
    ))
  )
    return;

  let built: RequestHistory;
  try {
    const options = await historyOptionsFor(sessionId, useModelStore.getState().activeModelId);
    built = await historyFor(upToRetry, undefined, options);
  } catch (err) {
    toast.error("Retry cancelled", String(err));
    return;
  }
  if (built.unavailable.length > 0) warnUnavailable(built.unavailable);

  // Read again after the awaits above, so the removal and the retry use the conversation as it is now.
  const current = messagesOf(sessionId);
  const idx = current.findIndex((m) => m.id === messageId);
  if (idx < 0 || !canRemoveFrom(current, idx)) return;
  removeAfter(sessionId, messageId, current.slice(idx + 1));

  // A retry runs on the model loaded now. If that differs from the reply before the prompt, the
  // change is shown before the prompt, as for a new prompt.
  const retried = current[idx];
  const modelId = useModelStore.getState().activeModelId;
  if (modelId) {
    const line = modelChangeLine(current.slice(0, idx), await sendTargetFor(modelId), retried);
    if (line) saveSystemLine(sessionId, line, retried.id);
  }
  await sendPrompt(sessionId, retried, built.history);
}

/** The messages up to and including `messageId`. Empty when the message is not in the conversation. */
function messagesUpTo(sessionId: string, messageId: string): Message[] {
  const messages = messagesOf(sessionId);
  const idx = messages.findIndex((m) => m.id === messageId);
  return idx < 0 ? [] : messages.slice(0, idx + 1);
}

/** Removes the messages after `messageId` from the chat and from the database. */
function removeAfter(sessionId: string, messageId: string, later: Message[]): void {
  if (later.length === 0) return;
  useChatStore.getState().removeMessagesAfter(sessionId, messageId);
  for (const msg of later) {
    if (msg.isError) db.deleteChatError(msg.id).catch(() => {});
    else db.deleteMessage(msg.id).catch(() => {});
  }
}
