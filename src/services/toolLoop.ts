import { messagesOf, useChatStore } from "../stores/chatStore";
import { type ApprovalDecision, useToolApprovalStore } from "../stores/toolApprovalStore";
import { useToolStore } from "../stores/toolStore";
import type { ChatToolCall, ToolApproval, ToolDefinition, WatchRun } from "../types";
import { isAppTool } from "../utils/appTools";
import { ASK_NOT_RUN_TEXT, ASK_SENT_TEXT, isAskTool, parseAskCall } from "../utils/askUser";
import { attachmentGate } from "../utils/attachments";
import { chatStateOf } from "../utils/chatTools";
import { errorMessage } from "../utils/errorMessage";
import { isDispatchOnlyTool, SEARCH_HISTORY_TOOL } from "../utils/searchHistory";
import { toast } from "../utils/toast";
import { type ToolState, toolAccess } from "../utils/toolAccess";
import { grantTargetOf } from "../utils/toolGrants";
import {
  buildToolMessage,
  cancelledOutcome,
  deniedOutcome,
  failedOutcome,
  MAX_ROUNDS,
  noSourceOutcome,
  notRunOutcome,
  noVisionOutcome,
  offeredTools,
  offOutcome,
  pendingToolCalls,
  resultOutcome,
  skippedOutcome,
  splitCalls,
  type ToolOutcome,
  timeoutOutcome,
  toolCallsRefused,
  toolImageRef,
  toolsAllowedAfter,
  unknownToolOutcome,
} from "../utils/toolLoop";
import { activeSourceIds, isOfferable } from "../utils/webSearchSources";
import { runAppTool } from "./appToolCalls";
import { historyFor, warnUnavailable } from "./chatHistory";
import { type ModelRun, type SendFailure, streamReply } from "./chatRun";
import { conversationImageResult } from "./conversationImage";
import * as db from "./database";
import type { ChatMessage } from "./geniex";
import { runHistorySearch } from "./historySearchTool";
import { loadModelCapabilities } from "./models";
import { withRunningCall } from "./runningCall";
import { executeTool } from "./tools";
import { historyOptionsFor } from "./transcribeInput";

/** Sessions whose tool loop the user stopped. A send clears its session's mark when it starts. */
const stoppedSessions = new Set<string>();

/** Starts a send. Clears the session's stop mark, so a Stop pressed during an earlier send does not end this one. */
export function beginToolRun(sessionId: string): void {
  stoppedSessions.delete(sessionId);
}

/**
 * Stops a chat's tool loop: no further request or tool call runs, and its pending approvals are
 * cancelled. Safe when no loop runs; the mark is cleared when the next send starts.
 */
export function abortToolLoop(sessionId: string): void {
  stoppedSessions.add(sessionId);
  useToolApprovalStore.getState().cancelApprovalsFor(sessionId);
}

/** True once the user has stopped the chat's tool loop. A request waiting for the server checks it too. */
export function isStopped(sessionId: string): boolean {
  return stoppedSessions.has(sessionId);
}

/**
 * Runs the tool rounds of a send. While the last reply has calls with no result, runs them (at most
 * MAX_CALLS_PER_ROUND per round) and asks the model again with the results, for at most MAX_ROUNDS
 * rounds. The request after the last round offers no tools. Resolves with the failure to show, or null.
 * Streaming state is cleared at the end, however the run ended.
 */
export async function runToolRounds(sessionId: string, run: ModelRun): Promise<SendFailure | null> {
  // The run owns the model between its requests too, when no stream is open (see `replyBelongsTo`).
  useChatStore.getState().setToolRunSessionId(sessionId);
  try {
    return await loopRounds(sessionId, run);
  } finally {
    const chat = useChatStore.getState();
    chat.setStreaming(false);
    chat.setActiveStream(null);
    chat.setToolRunSessionId(null);
  }
}

async function loopRounds(sessionId: string, run: ModelRun): Promise<SendFailure | null> {
  let rounds = 0;
  let failure: SendFailure | null = null;
  let calls = pendingToolCalls(messagesOf(sessionId));
  while (!isStopped(sessionId) && rounds < MAX_ROUNDS && calls.length > 0) {
    rounds += 1;
    const end = await runRound(sessionId, calls, run.modelId);
    // A question waits for the user: the reply ends here and no further request is made.
    if (end.kind === "halted" || isStopped(sessionId)) break;
    failure = await requestAfterRound(sessionId, run, rounds);
    if (failure) break;
    calls = pendingToolCalls(messagesOf(sessionId));
  }
  if (isStopped(sessionId)) answerPendingCalls(sessionId, cancelledOutcome());
  return failure;
}

/**
 * Runs one round's calls in order, then records the skipped ones. A stop ends the round before its next call. A
 * question (`ask_user`) that runs halts the round: the calls after it get a not-run result, and no skipped rows follow.
 */
async function runRound(
  sessionId: string,
  calls: ChatToolCall[],
  modelId: string | null,
): Promise<BatchEnd> {
  const split = splitCalls(calls);
  const end = await runCallsInOrder(
    sessionId,
    split.run,
    () => isStopped(sessionId),
    async (call) => {
      const outcome = await outcomeForCall(chatRunRules(sessionId), call, modelId);
      return { outcome, halt: askHaltOf(call, outcome) };
    },
  );
  if (end.kind === "halted") {
    answerPendingCalls(sessionId, notRunOutcome(ASK_NOT_RUN_TEXT));
    return end;
  }
  for (const call of split.skipped) addToolRow(sessionId, call, skippedOutcome());
  return end;
}

/**
 * The outcome of an `ask_user` call: an ok result when its arguments parse, else a failed one the model can answer.
 * The app runs it, so the backend never sees the call.
 */
export function askOutcome(call: ChatToolCall): ToolOutcome {
  const parsed = parseAskCall(call);
  if (!parsed.ok) return failedOutcome(parsed.error, "auto");
  return { status: "ok", content: ASK_SENT_TEXT, approval: "auto" };
}

/**
 * The halt an outcome sets on its batch: an `ask_user` call that ran ends the batch with its question. Any other
 * outcome, and a failed question, halts nothing.
 */
export function askHaltOf(call: ChatToolCall, outcome: ToolOutcome): BatchHalt | null {
  if (!isAskTool(call.name) || outcome.status !== "ok") return null;
  const parsed = parseAskCall(call);
  return parsed.ok ? { kind: "asked", question: parsed.ask.question } : null;
}

/**
 * Why a batch stops after a call. `failed`: the stall guard ends the turn with this reason. `asked`: the call put a
 * question to the user, so the turn ends as done with it and waits for the answer. Neither is a failure of the call.
 */
export type BatchHalt = { kind: "failed"; reason: string } | { kind: "asked"; question: string };

/** What one call of a batch produced: its outcome, and a `halt` that ends the batch after its row. */
export interface CallStep {
  outcome: ToolOutcome;
  halt?: BatchHalt | null;
}

/** How a batch of calls ended: every call ran, the user stopped it before a call, or a step halted it. */
export type BatchEnd =
  | { kind: "completed" }
  | { kind: "stopped" }
  | { kind: "halted"; halt: BatchHalt };

/**
 * Runs a batch of calls in order, and writes each call's row as soon as its outcome is known. `isStopped` is checked
 * before each call: when it is true the batch ends there, and the calls after it stay unanswered for the caller to
 * record. `runOne` decides a call's outcome; a `halt` in its step ends the batch after that call's row. Shared by a
 * chat round and a Dispatch step, which each record what the unanswered calls get.
 */
export async function runCallsInOrder(
  sessionId: string,
  calls: ChatToolCall[],
  isStopped: () => boolean,
  runOne: (call: ChatToolCall) => Promise<CallStep>,
): Promise<BatchEnd> {
  for (const call of calls) {
    if (isStopped()) return { kind: "stopped" };
    const step = await runOne(call);
    addToolRow(sessionId, call, step.outcome);
    if (step.halt) return { kind: "halted", halt: step.halt };
  }
  return { kind: "completed" };
}

/**
 * Who decides the calls of one run: the session it belongs to (its grants and its approval requests use it),
 * the state each tool has in this kind of run, which tools are switched on for the session, and how the user is
 * asked about a tool set to Request approval.
 */
export interface RunRules {
  sessionId: string;
  /** The state of a tool in this run: the chat state for a chat, the Dispatch state for a conversation. */
  stateOf: (name: string) => ToolState;
  /** True when the tool is switched on for this run. A tool that is not gets an off result. */
  switchedOn: (name: string) => boolean;
  /** Asks the user about one call. Resolves with the answer. */
  ask: (call: ChatToolCall) => Promise<ApprovalDecision>;
  /** True once the user has stopped the run. An app tool job checks it while it runs. */
  isStopped: () => boolean;
  /** The longest a tool result may be, in characters, in this run. Undefined leaves the backend default. */
  resultMaxChars?: number;
  /**
   * True when `web_fetch` in this run reads a page without checking its robots.txt. Set for a Dispatch run only; a
   * chat run leaves it undefined, so the call goes out as before.
   */
  ignoreRobots?: boolean;
  /**
   * The scheduled Dispatch run a call belongs to, sent with every registry call so `web_fetch` can say what changed
   * since the previous run. Undefined (not sent) for a chat and for a conversation that no schedule started.
   */
  watch?: WatchRun;
}

/** The rules of a run that the caller gives; `runRules` adds the session and the switched-on check. */
export type RunRuleParts = Omit<RunRules, "sessionId" | "switchedOn">;

/**
 * The rules of a run in a session. The caller gives the state of each tool, how the user is asked, the stop check, and
 * the run's options (the result budget and robots.txt handling; none for a chat).
 */
export function runRules(sessionId: string, parts: RunRuleParts): RunRules {
  return {
    ...parts,
    sessionId,
    switchedOn: (name) => useToolStore.getState().isToolEnabledInChat(sessionId, name),
  };
}

/** The rules of a chat run: the chat states, the chat's approval dialog, and the chat's Stop. */
export function chatRunRules(sessionId: string): RunRules {
  return runRules(sessionId, {
    stateOf: (name) => chatStateOf(name, useToolStore.getState().states),
    ask: (call) => requestToolApproval(sessionId, call),
    isStopped: () => isStopped(sessionId),
  });
}

/**
 * The outcome of one call in a run, the same rule for a chat and a Dispatch conversation. An unknown tool is an
 * error. A tool that is Off or switched off for the run is left out. A tool with no search source is not offered.
 * A tool set to On runs. A tool set to Request approval runs once the session has its grant, and otherwise waits
 * for `rules.ask`. Resolves with the result, or with denied (also a question that timed out), cancelled or off.
 * A "chat" answer stores a grant for the call's target when it has one; otherwise it runs the call once.
 */
export async function outcomeForCall(
  rules: RunRules,
  call: ChatToolCall,
  modelId: string | null,
): Promise<ToolOutcome> {
  const tools = useToolStore.getState();
  const spec = tools.tools.find((item) => item.name === call.name);
  if (!spec) return unknownToolOutcome(call.name);

  const state = rules.stateOf(call.name);
  const granted = tools.hasGrantFor(rules.sessionId, call.name, call.arguments);
  const access = toolAccess(state, granted);
  if (access === "skip" || !rules.switchedOn(call.name)) return offOutcome();
  if (!isOfferable(spec, tools.enabledSearchSources, tools.searchSources)) {
    return noSourceOutcome();
  }
  // An app tool runs here, never in the backend. ask_user never asks for approval; the others do, as any tool.
  if (isAskTool(call.name)) return askOutcome(call);
  // The call shows as running in its conversation while it runs, whatever its approval was.
  const run = (approval: ToolApproval) =>
    withRunningCall(rules.sessionId, call, () => runTool(call, approval, rules, modelId));
  if (access === "run") return run(state === "on" ? "auto" : "chat");

  const decision = await rules.ask(call);
  switch (decision) {
    case "deny":
      return deniedOutcome();
    case "cancel":
      return cancelledOutcome();
    case "timeout":
      return timeoutOutcome();
    case "once":
      return run("once");
    case "chat": {
      // A call that cannot be scoped (see `grantTargetOf`) is allowed for this call only: no grant is stored.
      const target = grantTargetOf(call.name, call.arguments);
      if (target === null) return run("once");
      void useToolStore.getState().grantForChat(rules.sessionId, call.name, target);
      return run("chat");
    }
  }
}

/**
 * Runs a call that was allowed: an app tool in the app (with the run's stop check), the Dispatch history search in the
 * app (leaving out the run's conversation), any other through the backend.
 */
function runTool(
  call: ChatToolCall,
  approval: ToolApproval,
  rules: RunRules,
  modelId: string | null,
): Promise<ToolOutcome> {
  if (isAppTool(call.name)) {
    return runAppTool(call, {
      sessionId: rules.sessionId,
      approval,
      isStopped: rules.isStopped,
      messages: messagesOf(rules.sessionId),
      resultMaxChars: rules.resultMaxChars,
    });
  }
  if (call.name === SEARCH_HISTORY_TOOL) {
    return runHistorySearch(call, {
      sessionId: rules.sessionId,
      approval,
      resultMaxChars: rules.resultMaxChars,
    });
  }
  return runCall(call, approval, modelId, rules);
}

/**
 * Asks the user about one call in the approval dialog. The request is for `sessionId`, so Stop can cancel it. The caller
 * may give the request's id, so it can answer the request later (a Dispatch timeout does).
 */
export function requestToolApproval(
  sessionId: string,
  call: ChatToolCall,
  id: string = crypto.randomUUID(),
): Promise<ApprovalDecision> {
  return useToolApprovalStore.getState().requestApproval({
    id,
    sessionId,
    toolName: call.name,
    arguments: call.arguments,
  });
}

/**
 * Runs a call with the saved folders. A `read_image` of a picture the conversation holds is read from its stored
 * path instead (see `conversationImageResult`). A thrown error becomes an error outcome, so the model still gets a
 * result. A successful image result is kept only when the model may receive images. The result is capped at
 * `resultMaxChars` when the run sets a budget (a Dispatch conversation); a chat passes none. The saved
 * "Read pages that need JavaScript" setting goes with every call, for both chats and Dispatch; only `web_fetch` reads it.
 * `ignoreRobots` and `watch` go with every call too: set by a Dispatch run, undefined (not sent) for a chat.
 */
async function runCall(
  call: ChatToolCall,
  approval: ToolApproval,
  modelId: string | null,
  rules: RunRules,
): Promise<ToolOutcome> {
  try {
    const tools = useToolStore.getState();
    const result =
      (await conversationImageResult(call.name, call.arguments, messagesOf(rules.sessionId))) ??
      (await executeTool(
        call.name,
        call.arguments,
        tools.allowedFolders,
        activeSourceIds(tools.enabledSearchSources, tools.searchSources),
        rules.resultMaxChars,
        tools.renderPages,
        rules.ignoreRobots,
        rules.watch,
      ));
    const { attachment } = result;
    if (!result.ok || attachment === undefined) return resultOutcome(result, approval);
    if (!(await mayReceiveImages(modelId))) return noVisionOutcome(result, approval);
    return {
      ...resultOutcome(result, approval),
      attachments: [toolImageRef(attachment, crypto.randomUUID())],
    };
  } catch (err) {
    return failedOutcome(errorMessage(err), approval);
  }
}

/** True when the model's settings scan confirms it can view images. No model, or no readable scan, means no. */
async function mayReceiveImages(modelId: string | null): Promise<boolean> {
  if (!modelId) return false;
  const entries = await loadModelCapabilities(modelId).catch(() => null);
  return attachmentGate("image", entries).allowed;
}

/** Adds a tool row to the chat and stores it at once, so a crash keeps every result already made. */
export function addToolRow(sessionId: string, call: ChatToolCall, outcome: ToolOutcome): void {
  const row = buildToolMessage(call, outcome, crypto.randomUUID(), Date.now());
  useChatStore.getState().addMessage(sessionId, row);
  db.saveMessage(sessionId, row).catch((err: unknown) => {
    console.warn("[tools] Could not save a tool result:", err);
  });
}

/** Gives every call of the last reply that has no result the outcome. */
export function answerPendingCalls(sessionId: string, outcome: ToolOutcome): void {
  for (const call of pendingToolCalls(messagesOf(sessionId))) {
    addToolRow(sessionId, call, outcome);
  }
}

/**
 * The request that follows a round, with the results so far. It offers tools unless the round limit
 * is reached; then the model must answer in plain text. Resolves with the request's failure, or null.
 */
async function requestAfterRound(
  sessionId: string,
  run: ModelRun,
  rounds: number,
): Promise<SendFailure | null> {
  if (!toolsAllowedAfter(rounds)) {
    toast.info(
      "Tool limit reached",
      `The model used tools ${MAX_ROUNDS} times in this reply. It must answer without them now.`,
    );
  }
  const tools = toolsAllowedAfter(rounds) ? await toolsForRun(sessionId, run) : undefined;
  let history: ChatMessage[];
  try {
    history = await historyNow(sessionId, run.modelId);
  } catch (err) {
    return { error: errorMessage(err) };
  }
  return streamReply(sessionId, history, run, tools, () => isStopped(sessionId));
}

/** The history of the chat as the server takes it now. Files that are no longer there are named once. */
async function historyNow(sessionId: string, modelId: string | null): Promise<ChatMessage[]> {
  const options = await historyOptionsFor(sessionId, modelId);
  const built = await historyFor(messagesOf(sessionId), undefined, options);
  if (built.unavailable.length > 0) warnUnavailable(built.unavailable);
  return built.history;
}

/** True once the warning for an unloaded tool store is logged. Cleared when the settings load. */
let warnedNotLoaded = false;

/**
 * Loads the tool settings if they are not loaded, before a request offers tools. When the load fails, the request
 * goes on without the registry tools: a warning is logged, once until the settings load. The caller then offers
 * what it has. Never rejects.
 */
export async function ensureToolsLoaded(): Promise<void> {
  await useToolStore.getState().ensureLoaded();
  if (useToolStore.getState().loaded) {
    warnedNotLoaded = false;
    return;
  }
  if (!warnedNotLoaded) {
    warnedNotLoaded = true;
    console.warn(
      "[tools] The tool settings are not loaded, so this request offers no registry tools.",
    );
  }
}

/**
 * The tool definitions a request offers: every tool whose state is not off and that is not switched
 * off for this chat. Undefined when none is on, or when the model's scan says it does not call tools.
 * An unknown or untested scan allows tools. When the settings are not loaded, none are offered.
 */
export async function toolsForRun(
  sessionId: string,
  run: ModelRun,
): Promise<ToolDefinition[] | undefined> {
  await ensureToolsLoaded();
  const store = useToolStore.getState();
  const { states, enabledSearchSources, searchSources, allowedFolders } = store;
  const chatTools = store.tools.filter(
    (spec) => !isDispatchOnlyTool(spec.name) && store.isToolEnabledInChat(sessionId, spec.name),
  );
  const offered = offeredTools(
    chatTools,
    states,
    enabledSearchSources,
    searchSources,
    allowedFolders,
  );
  if (offered.length === 0) return undefined;
  if (run.modelId && (await modelRefusesTools(run.modelId))) return undefined;
  return offered;
}

export async function modelRefusesTools(modelId: string): Promise<boolean> {
  const entries = await loadModelCapabilities(modelId).catch(() => []);
  return toolCallsRefused(entries);
}
