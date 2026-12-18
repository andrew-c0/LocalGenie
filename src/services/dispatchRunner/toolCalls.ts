import { useDispatchMemoryStore } from "../../stores/dispatchMemoryStore";
import { useDispatchStore } from "../../stores/dispatchStore";
import { useToolStore } from "../../stores/toolStore";
import type { ChatToolCall, ToolDefinition } from "../../types";
import { ASK_NOT_RUN_TEXT } from "../../utils/askUser";
import { judgeCall, judgeResult, NOT_RUN_TEXT } from "../../utils/dispatchGuards";
import {
  isRememberTool,
  memoryOnFor,
  parseRememberCall,
  REMEMBER_SAVED_TEXT,
  REMEMBER_TOOL,
} from "../../utils/dispatchMemory";
import type { TurnEnd } from "../../utils/dispatchTask";
import {
  conversationMayUse,
  cutNotes,
  dispatchStateOf,
  effectiveDispatchStates,
  isDispatchTool,
  NOTES_SAVED_TEXT,
  NOTES_TOOL,
  parseNotesCall,
} from "../../utils/dispatchTools";
import { errorMessage } from "../../utils/errorMessage";
import type { ToolState } from "../../utils/toolAccess";
import {
  cancelledOutcome,
  failedCallOutcome,
  NO_CALL_LIMIT,
  notRunOutcome,
  offeredTools,
  splitCalls,
  type ToolOutcome,
} from "../../utils/toolLoop";
import {
  answerPendingCalls,
  askHaltOf,
  type BatchHalt,
  type CallStep,
  outcomeForCall,
  runCallsInOrder,
  runRules,
} from "../toolLoop";
import { askWhileNeedsYou } from "./approval";
import { type Turn, taskNamed } from "./state";

/**
 * The tools a request offers: the registry tools whose Dispatch state is On or Request approval and that are
 * switched on for this conversation, plus the notes tool, and the remember tool when `rememberOn` (memory is used
 * for the conversation). An Off tool is not offered. The Dispatch states are read at each request. A tool with no
 * Dispatch state of its own is On.
 */
export function conversationTools(sessionId: string, rememberOn: boolean): ToolDefinition[] {
  const store = useToolStore.getState();
  const states = dispatchStates();
  const mayUse = store.tools.filter((spec) =>
    conversationMayUse(states[spec.name] ?? "off", store.isToolEnabledInChat(sessionId, spec.name)),
  );
  const registry = offeredTools(
    mayUse,
    states,
    store.enabledSearchSources,
    store.searchSources,
    store.allowedFolders,
  );
  return [...registry, NOTES_TOOL, ...(rememberOn ? [REMEMBER_TOOL] : [])];
}

/**
 * Runs a reply's calls in order, every one of them: an unattended conversation has no per-reply cap. Before each
 * call the stall guard judges it: a call the model keeps repeating is not run, and its row carries the nudge. After
 * each call that ran, the guard counts a streak of errors. A user stop ends the calls with a cancelled result, so
 * each call still has a row. A guard stop ends the calls with a not-run result and the turn with the guard's reason.
 * An `ask_user` call that runs ends the turn as done with its question, and the calls after it get a not-run result.
 * `resultMaxChars` caps each registry tool result. Resolves with the turn's end when a halt ends it, else null.
 */
export async function runCalls(
  turn: Turn,
  calls: ChatToolCall[],
  resultMaxChars: number | undefined,
): Promise<TurnEnd | null> {
  const { run } = splitCalls(calls, NO_CALL_LIMIT);
  const end = await runCallsInOrder(
    turn.sessionId,
    run,
    () => turn.stopRequested,
    (call) => guardedStep(turn, call, resultMaxChars),
  );
  if (end.kind === "halted") return endByHalt(turn, end.halt);
  if (end.kind === "stopped") answerPendingCalls(turn.sessionId, cancelledOutcome());
  return null;
}

/**
 * One call of a turn, judged by the stall guard: a repeated call is not run and gets its nudge; any other call runs,
 * and its result feeds the error streak. The guard's stop, if it sets one, halts the calls after this one.
 */
async function guardedStep(
  turn: Turn,
  call: ChatToolCall,
  resultMaxChars: number | undefined,
): Promise<CallStep> {
  const judgement = judgeCall(turn.guard, call);
  turn.guard = judgement.state;
  if (judgement.kind === "repeat") {
    return { outcome: notRunOutcome(judgement.nudge), halt: guardHalt(judgement.stop) };
  }
  const outcome = await resultOf(turn, call, resultMaxChars);
  const judged = countsTowardFailures(call)
    ? judgeResult(turn.guard, outcome.status, outcome.content)
    : { state: turn.guard, stop: null };
  turn.guard = judged.state;
  return { outcome, halt: askHaltOf(call, outcome) ?? guardHalt(judged.stop) };
}

/**
 * True for a call whose error results count toward the failure streak. A remember call does not: a suggestion the
 * backend refuses (a full list, say) is an answer for the model, not a reason to end the turn.
 */
function countsTowardFailures(call: ChatToolCall): boolean {
  return !isRememberTool(call.name);
}

/** The halt of a guard stop message, or null when the guard does not stop the turn. */
function guardHalt(stop: string | null): BatchHalt | null {
  return stop === null ? null : { kind: "failed", reason: stop };
}

/**
 * The end of a turn a batch halted. The calls still without a result get a not-run result. A guard stop ends the
 * turn as failed with its reason; a question ends it as done, its answer being the question, so the notice and the
 * status show what the model asked.
 */
function endByHalt(turn: Turn, halt: BatchHalt): TurnEnd {
  if (halt.kind === "asked") {
    answerPendingCalls(turn.sessionId, notRunOutcome(ASK_NOT_RUN_TEXT));
    return { status: "done", answer: halt.question };
  }
  answerPendingCalls(turn.sessionId, notRunOutcome(NOT_RUN_TEXT));
  return { status: "failed", error: halt.reason };
}

function resultOf(
  turn: Turn,
  call: ChatToolCall,
  resultMaxChars: number | undefined,
): Promise<ToolOutcome> {
  if (isDispatchTool(call.name)) return notesOutcome(turn, call);
  if (isRememberTool(call.name)) return rememberOutcome(turn, call);
  return registryOutcome(turn, call, resultMaxChars);
}

/** The Dispatch state of a tool now: the one the user set, else On. */
function dispatchStateNow(name: string): ToolState {
  return dispatchStateOf(name, useToolStore.getState().dispatchStates);
}

/** The Dispatch state of every tool, with the default On for a tool the user has not set. */
function dispatchStates(): Record<string, ToolState> {
  const store = useToolStore.getState();
  return effectiveDispatchStates(
    store.tools.map((spec) => spec.name),
    store.dispatchStates,
  );
}

/**
 * A registry tool call, decided by the same rule as a chat call, with the Dispatch states. The tool is switched on
 * for this conversation; a Request approval tool asks, and the conversation waits as needs_you while the question
 * is open. A Dispatch run always sends `ignoreRobots`: an unattended conversation reads pages without the robots.txt check.
 * A conversation a schedule started also sends its `watch`, so `web_fetch` can say what changed since the previous run.
 */
function registryOutcome(
  turn: Turn,
  call: ChatToolCall,
  resultMaxChars: number | undefined,
): Promise<ToolOutcome> {
  const rules = runRules(turn.sessionId, {
    stateOf: dispatchStateNow,
    ask: (item) => askWhileNeedsYou(turn, item),
    isStopped: () => turn.stopRequested,
    resultMaxChars,
    ignoreRobots: true,
    watch: turn.watch ?? undefined,
  });
  return outcomeForCall(rules, call, turn.modelId);
}

/** The notes tool: replaces the conversation's notes with the text. Bad arguments are a failed result. */
async function notesOutcome(turn: Turn, call: ChatToolCall): Promise<ToolOutcome> {
  const parsed = parseNotesCall(call);
  if (!parsed.ok) return failedCallOutcome(parsed.error, "auto");
  try {
    await useDispatchStore.getState().update(turn.taskId, { notes: cutNotes(parsed.text) });
    return { status: "ok", content: NOTES_SAVED_TEXT, approval: "auto" };
  } catch (err) {
    return failedCallOutcome(errorMessage(err), "auto");
  }
}

/**
 * The remember tool: suggests one fact for the user to review. It is never a stored memory until the user accepts it,
 * so it needs no approval and never waits for one. A call made where memory is not used fails with the reason. The
 * backend's refusal (for example a full list of suggestions) is the result text, and the turn goes on.
 */
async function rememberOutcome(turn: Turn, call: ChatToolCall): Promise<ToolOutcome> {
  const task = taskNamed(turn.taskId);
  if (!memoryOnFor(task, useDispatchMemoryStore.getState().enabled)) {
    return failedCallOutcome(
      "Memory is not used in this conversation, so this tool is not available.",
      "auto",
    );
  }
  const parsed = parseRememberCall(call);
  if (!parsed.ok) return failedCallOutcome(parsed.error, "auto");
  try {
    await useDispatchMemoryStore.getState().suggest(parsed.fact, turn.taskId);
    return { status: "ok", content: REMEMBER_SAVED_TEXT, approval: "auto" };
  } catch (err) {
    return failedCallOutcome(errorMessage(err), "auto");
  }
}
