import { useDispatchStore } from "../../stores/dispatchStore";
import { useToolStore } from "../../stores/toolStore";
import type { ChatToolCall, ToolDefinition } from "../../types";
import { ASK_NOT_RUN_TEXT } from "../../utils/askUser";
import { judgeCall, judgeResult, NOT_RUN_TEXT } from "../../utils/dispatchGuards";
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
  failedOutcome,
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
import type { Turn } from "./state";

/**
 * The tools a request offers: the registry tools whose Dispatch state is On or Request approval and that are
 * switched on for this conversation, plus the notes tool. An Off tool is not offered. The Dispatch states are read
 * at each request. A tool with no Dispatch state of its own is On.
 */
export function conversationTools(sessionId: string): ToolDefinition[] {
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
  return [...registry, NOTES_TOOL];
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
  const judged = judgeResult(turn.guard, outcome.status, outcome.content);
  turn.guard = judged.state;
  return { outcome, halt: askHaltOf(call, outcome) ?? guardHalt(judged.stop) };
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
  return isDispatchTool(call.name)
    ? notesOutcome(turn, call)
    : registryOutcome(turn, call, resultMaxChars);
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
 * is open.
 */
function registryOutcome(
  turn: Turn,
  call: ChatToolCall,
  resultMaxChars: number | undefined,
): Promise<ToolOutcome> {
  const rules = runRules(
    turn.sessionId,
    dispatchStateNow,
    (item) => askWhileNeedsYou(turn, item),
    () => turn.stopRequested,
    resultMaxChars,
  );
  return outcomeForCall(rules, call, turn.modelId);
}

/** The notes tool: replaces the conversation's notes with the text. Bad arguments are a failed result. */
async function notesOutcome(turn: Turn, call: ChatToolCall): Promise<ToolOutcome> {
  const parsed = parseNotesCall(call);
  if (!parsed.ok) return failedOutcome(parsed.error, "auto");
  try {
    await useDispatchStore.getState().update(turn.taskId, { notes: cutNotes(parsed.text) });
    return { status: "ok", content: NOTES_SAVED_TEXT, approval: "auto" };
  } catch (err) {
    return failedOutcome(errorMessage(err), "auto");
  }
}
