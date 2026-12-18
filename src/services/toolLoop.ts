import { ensureMessagesLoaded, messagesOf, useChatStore } from "../stores/chatStore";
import { type ApprovalDecision, useToolApprovalStore } from "../stores/toolApprovalStore";
import { useToolStore } from "../stores/toolStore";
import type { ChatToolCall, ToolApproval } from "../types";
import { isAppTool } from "../utils/appTools";
import { ASK_NOT_RUN_TEXT, ASK_SENT_TEXT, isAskTool, parseAskCall } from "../utils/askUser";
import { chatStateOf } from "../utils/chatTools";
import { errorMessage } from "../utils/errorMessage";
import { SEARCH_HISTORY_TOOL } from "../utils/searchHistory";
import { toast } from "../utils/toast";
import { toolAccess } from "../utils/toolAccess";
import { grantTargetOf } from "../utils/toolGrants";
import {
  buildToolMessage,
  cancelledOutcome,
  deniedOutcome,
  failedCallOutcome,
  MAX_ROUNDS,
  noSourceOutcome,
  notRunOutcome,
  offOutcome,
  pendingToolCalls,
  skippedCallOutcome,
  splitCalls,
  type ToolOutcome,
  timeoutOutcome,
  toolsAllowedAfter,
  unknownToolOutcome,
} from "../utils/toolLoop";
import { isOfferable } from "../utils/webSearchSources";
import { runAppTool } from "./appToolCalls";
import { historyFor, warnUnavailable } from "./chatHistory";
import { type ModelRun, type SendFailure, streamReply } from "./chatRun";
import * as db from "./database";
import type { ChatMessage } from "./geniex";
import { runHistorySearch } from "./historySearchTool";
import { withRunningCall } from "./runningCall";
import { runCall } from "./toolCallRun";
import { isStopped } from "./toolLoopStop";
import { toolsForRun } from "./toolOffers";
import type { RunRules } from "./toolRunRules";
import { runRules } from "./toolRunRules";
import { historyOptionsFor } from "./transcribeInput";

// The stop marks, run rules and tool offers live in their own modules; re-exported so existing imports keep working.
export * from "./toolLoopStop";
export * from "./toolOffers";
export * from "./toolRunRules";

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
    // The rounds read and write the conversation's messages, so they are read first (a no-op once they are).
    await ensureMessagesLoaded(sessionId);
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
  for (const call of split.skipped) addToolRow(sessionId, call, skippedCallOutcome());
  return end;
}

/**
 * The outcome of an `ask_user` call: an ok result when its arguments parse, else a failed one the model can answer.
 * The app runs it, so the backend never sees the call.
 */
function askOutcome(call: ChatToolCall): ToolOutcome {
  const parsed = parseAskCall(call);
  if (!parsed.ok) return failedCallOutcome(parsed.error, "auto");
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
type BatchEnd = { kind: "completed" } | { kind: "stopped" } | { kind: "halted"; halt: BatchHalt };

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

/** The rules of a chat run: the chat states, the chat's approval dialog, and the chat's Stop. */
function chatRunRules(sessionId: string): RunRules {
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

/** Adds a tool row to the chat and stores it at once, so a crash keeps every result already made. */
function addToolRow(sessionId: string, call: ChatToolCall, outcome: ToolOutcome): void {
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
