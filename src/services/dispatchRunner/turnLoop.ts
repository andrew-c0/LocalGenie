import { messagesOf, overridesOf } from "../../stores/chatStore";
import { useDispatchMemoryStore } from "../../stores/dispatchMemoryStore";
import { useDispatchStore } from "../../stores/dispatchStore";
import type { Message, SystemPromptBlock, ToolDefinition } from "../../types";
import { isContextOverflow } from "../../utils/chatError";
import { effectiveCompaction } from "../../utils/compactionSettings";
import { compactionDue, requestOverheadTokens } from "../../utils/compactionTrigger";
import { contextMessagesOf } from "../../utils/contextMessages";
import { countSummary, mustAnswerNow, readingProgressed } from "../../utils/dispatchGuards";
import { stepLogLine } from "../../utils/dispatchLog";
import { dispatchMemoryBlock, memoryInUse, memoryOnFor } from "../../utils/dispatchMemory";
import {
  CUT_RETRY_NOTE,
  continuationText,
  dispatchPromptBlock,
  requestTailText,
} from "../../utils/dispatchPrompt";
import { dispatchWindowReason } from "../../utils/dispatchSampling";
import { dispatchSkillsBlock, skillsBudgetReason } from "../../utils/dispatchSkills";
import { modelChangeFault } from "../../utils/dispatchStart";
import type { TurnEnd } from "../../utils/dispatchTask";
import { errorMessage } from "../../utils/errorMessage";
import { readingMeasureOf, readingRecordText } from "../../utils/readingProgress";
import { resultBudgetChars } from "../../utils/resultBudget";
import { isSystemEvent } from "../../utils/systemEvents";
import { parseThinking } from "../../utils/thinking";
import { toast } from "../../utils/toast";
import { cancelledOutcome } from "../../utils/toolLoop";
import { isReplyMessage } from "../../utils/toolRecords";
import { stopSummary, summariseConversation } from "../chatCompaction";
import { historyFor, warnUnavailable } from "../chatHistory";
import {
  type ModelRun,
  resolveModelRun,
  type SendFailure,
  showChatError,
  streamReply,
} from "../chatRun";
import { getCompactionSettings } from "../compaction";
import * as geniex from "../geniex";
import { answerPendingCalls, ensureToolsLoaded, modelRefusesTools } from "../toolLoop";
import { historyOptionsFor } from "../transcribeInput";
import { finishStreaming, waitForChatIdle } from "./chatGate";
import { addMessage, userMessage } from "./records";
import { type Turn, taskNamed } from "./state";
import { conversationTools, runCalls } from "./toolCalls";

/**
 * Runs the steps of a turn until it ends and returns how it ended. A step is one model call and the tool calls
 * it makes; the turn ends when a reply has no tool call, the user stops it, or an error ends it. An error that
 * escapes a step fails the turn. The caller records the end.
 */
export async function runLoop(turn: Turn): Promise<TurnEnd> {
  try {
    // Calls that have no result yet (the app stopped on them) get a cancelled one, so the history stays valid.
    answerPendingCalls(turn.sessionId, cancelledOutcome());
    return await driveTurn(turn);
  } catch (err) {
    return { status: "failed", error: errorMessage(err) };
  }
}

async function driveTurn(turn: Turn): Promise<TurnEnd> {
  let end: TurnEnd | null = null;
  while (end === null) end = await runStep(turn, false);
  return end;
}

/**
 * One model call and the tool calls it makes. Before the call: a stop ends the turn, the model must be the one
 * the turn started on and call tools, and the context is summarised when due. A context overflow summarises
 * once and retries.
 */
async function runStep(turn: Turn, overflowRetried: boolean): Promise<TurnEnd | null> {
  if (turn.stopRequested) return { status: "stopped" };
  await waitForChatIdle();
  if (turn.stopRequested) return { status: "stopped" };
  const model = await resolveModelRun(turn.sessionId);
  const fault = modelChangeFault(turn.modelId, model.modelId);
  if (fault) return { status: "failed", error: fault };
  if (model.modelId !== null && (await modelRefusesTools(model.modelId))) {
    return {
      status: "failed",
      error:
        "The model does not call tools (its settings scan says so), so a Dispatch conversation cannot run on it.",
    };
  }
  // The window is known only now, from the model's settings, so the window and the skills' budget are checked here
  // (before any request).
  const windowFault = dispatchWindowReason(model.contextWindow, model.modelId ?? "the model");
  if (windowFault) return { status: "failed", error: windowFault };
  const skillsFault = skillsBudgetReason(taskNamed(turn.taskId).skills, model.contextWindow);
  if (skillsFault) return { status: "failed", error: skillsFault };
  logSamplingOnce(turn, model);
  await compactIfDue(turn, model);
  if (turn.stopRequested) return { status: "stopped" };
  return sendStep(turn, model, overflowRetried);
}

/**
 * Logs the sampling the turn runs with, once per turn, so the user can check a Dispatch conversation uses its
 * profile. The values are the effective ones: the profile, then the chat's overrides.
 */
function logSamplingOnce(turn: Turn, model: ModelRun): void {
  if (turn.samplingLogged) return;
  turn.samplingLogged = true;
  console.info("[dispatch] sampling:", {
    temperature: model.settings.temperature,
    topP: model.settings.topP,
    repetitionPenalty: model.settings.repetitionPenalty,
  });
}

/**
 * The system blocks every request of a turn sends: the model's, then the Dispatch block, then the conversation's
 * skills (when it attaches any), then its memory (when memory is in use and has entries). The order is fixed, so the
 * prefix the server caches stays the same.
 */
function requestSystemBlocks(turn: Turn, model: ModelRun): SystemPromptBlock[] {
  const task = taskNamed(turn.taskId);
  const skillsBlock = dispatchSkillsBlock(task.skills);
  const memoryBlock = dispatchMemoryBlock(memoryInUse(task, memoryEnabledNow()));
  return [
    ...model.systemBlocks,
    dispatchPromptBlock(),
    ...(skillsBlock ? [skillsBlock] : []),
    ...(memoryBlock ? [memoryBlock] : []),
  ];
}

/** The global "Use memory in Dispatch" switch, as it is now. */
function memoryEnabledNow(): boolean {
  return useDispatchMemoryStore.getState().enabled;
}

/**
 * Summarises the conversation when the context reaches the threshold. Its compaction is on by session override.
 * The overhead is what each request adds to the conversation: the system blocks (the model's, Dispatch's, the
 * skills and the memory), the tools and the request tail (the notes and the reading record).
 */
async function compactIfDue(turn: Turn, model: ModelRun): Promise<void> {
  const settings = effectiveCompaction(await getCompactionSettings(), overridesOf(turn.sessionId));
  const messages = requestMessagesOf(turn.sessionId);
  const prompt = lastSpokenMessage(messages);
  if (!prompt) return;
  const due = compactionDue({
    enabled: settings.enabled,
    thresholdPercent: settings.thresholdPercent,
    messages,
    prompt,
    windowTokens: model.contextWindow,
    overheadTokens: requestOverheadTokens({
      systemBlocks: requestSystemBlocks(turn, model),
      tools: await toolsFor(turn),
      extraText: requestTailOf(turn, false),
    }),
  });
  if (due) await summarise(turn, model);
}

/**
 * Summarises the conversation and adds the line after the summary, which restates the user's last request. The
 * summary that reaches a limit gets the answer-now line. True when the summary was stored.
 */
async function summarise(turn: Turn, model: ModelRun): Promise<boolean> {
  const outcome = await summariseConversation(turn.sessionId, model);
  if (outcome.status === "done") {
    countSummaryOf(turn);
    const line = continuationText(
      contextMessagesOf(messagesOf(turn.sessionId)),
      mustAnswerNow(turn.summaryCount),
    );
    addMessage(turn.sessionId, userMessage(line));
    return true;
  }
  if (outcome.status === "failed") toast.error("Summary failed", outcome.reason);
  return false;
}

/**
 * Counts the summary the turn stored. It is progress when the reading moved on since the previous summary (or since
 * the turn started): the measure is the run's whole reading, so a window or a display limit does not hide it.
 */
function countSummaryOf(turn: Turn): void {
  const reading = readingMeasureOf(messagesOf(turn.sessionId));
  turn.summaryCount = countSummary(turn.summaryCount, readingProgressed(turn.reading, reading));
  turn.reading = reading;
}

/** The newest message that is not a system line. The context is counted up to it. */
function lastSpokenMessage(messages: Message[]): Message | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (!isSystemEvent(messages[i])) return messages[i];
  }
  return undefined;
}

/** How many times an empty reply is asked for again, as the same step, before the turn fails. */
export const EMPTY_REPLY_RETRIES = 2;

/** The turn's failure when the model returned an empty reply on every try of a step (the first try and each retry). */
export const EMPTY_REPLY_FAILURE = `The model returned an empty reply ${EMPTY_REPLY_RETRIES + 1} times in a row. Send a message to continue, or try another model.`;

/**
 * The turn's failure when a reply stopped at the length limit twice in a row, the step's first try and its one retry.
 * A cut reply is not an answer and its calls are not run; the partial replies stay in the conversation.
 */
export const CUT_OFF_FAILURE =
  "The reply was cut off at the length limit twice in a row (the model thought too long, the context window is full, or Max tokens is too small), so the turn stopped. Raise the Dispatch context window or Max tokens, or switch some tools off.";

/** The finish reason the server gives a reply that ran out of tokens. */
const LENGTH_FINISH = "length";

/**
 * Where a request stands within its step: the step's number, the empty replies asked for again so far, and whether
 * the step's reply was already cut off at the length limit and asked for again.
 */
interface RequestAttempt {
  step: number;
  emptyRetries: number;
  cutRetried: boolean;
}

/**
 * Starts a step: numbers it in the record, then sends its first request. The step counter is written for the
 * record; it is not shown.
 */
async function sendStep(
  turn: Turn,
  model: ModelRun,
  overflowRetried: boolean,
): Promise<TurnEnd | null> {
  const updated = await useDispatchStore
    .getState()
    .update(turn.taskId, { steps: taskNamed(turn.taskId).steps + 1 });
  return requestStep(turn, model, overflowRetried, {
    step: updated.steps,
    emptyRetries: 0,
    cutRetried: false,
  });
}

/**
 * Sends one request with the conversation's history, its notes and its tools, then handles the reply. A request
 * that returns no reply (no text and no call) is sent again with the same history, up to EMPTY_REPLY_RETRIES
 * times. A reply cut off at the length limit is sent again once, with a note to think briefly; its partial text
 * is left out of the request (see requestMessagesOf). A retry is the same step: no message is added and the step
 * number does not change.
 */
async function requestStep(
  turn: Turn,
  model: ModelRun,
  overflowRetried: boolean,
  attempt: RequestAttempt,
): Promise<TurnEnd | null> {
  const options = await historyOptionsFor(turn.sessionId, model.modelId, "dispatch");
  const { history, unavailable } = await historyFor(
    requestMessagesOf(turn.sessionId),
    undefined,
    options,
  );
  if (unavailable.length > 0) warnUnavailable(unavailable);
  // The system prompt is the same for every request; the tail (the notes and the reading record) goes last, for this
  // request only.
  const request: ModelRun = { ...model, systemBlocks: requestSystemBlocks(turn, model) };
  const sent = historyWithTail(history, requestTailOf(turn, attempt.cutRetried));
  const tools = await toolsFor(turn);
  const messageCountBefore = messagesOf(turn.sessionId).length;
  const failure = await streamReply(turn.sessionId, sent, request, tools, () => turn.stopRequested);
  finishStreaming();
  const reply = lastReply(messagesOf(turn.sessionId).slice(messageCountBefore));
  console.info(stepLogLine(attempt.step, reply));
  if (failure) return onStreamFailure(turn, model, failure, overflowRetried);
  if (reply && isCutOffReply(reply) && !turn.stopRequested && !attempt.cutRetried) {
    console.warn(
      `[dispatch] Step ${attempt.step} was cut off at the length limit; sending it again once, asking for a brief think.`,
    );
    return retryRequest(turn, overflowRetried, { ...attempt, cutRetried: true });
  }
  if (!reply && !turn.stopRequested && attempt.emptyRetries < EMPTY_REPLY_RETRIES) {
    const retry = attempt.emptyRetries + 1;
    console.warn(
      `[dispatch] Step ${attempt.step} returned an empty reply; sending it again (retry ${retry} of ${EMPTY_REPLY_RETRIES}).`,
    );
    return retryRequest(turn, overflowRetried, { ...attempt, emptyRetries: retry });
  }
  return handleReply(turn, reply, model);
}

/**
 * The tools a request offers. A turn that must answer offers none: an empty list adds no `tools` to the request
 * (see apply_tools in src-tauri/src/commands/chat_helpers.rs). Otherwise the conversation's tools, after the tool
 * settings are loaded. If they cannot load, the conversation offers only the notes tool and the turn goes on.
 */
async function toolsFor(turn: Turn): Promise<ToolDefinition[]> {
  if (mustAnswerNow(turn.summaryCount)) return [];
  await ensureToolsLoaded();
  const rememberOn = memoryOnFor(taskNamed(turn.taskId), memoryEnabledNow());
  return conversationTools(turn.sessionId, rememberOn);
}

/**
 * The notes, the reading record and, for the one retry of a cut-off reply, the note to think briefly, that one request
 * ends with. Null when there is none. The reading record is built from every stored message of the run, with the
 * answer-now form once the turn must answer.
 */
function requestTailOf(turn: Turn, cutRetried: boolean): string | null {
  const record = readingRecordText(messagesOf(turn.sessionId), mustAnswerNow(turn.summaryCount));
  return requestTailText(taskNamed(turn.taskId).notes, record, cutRetried ? CUT_RETRY_NOTE : null);
}

/** True for a reply the server cut off at the length limit. Its text is partial and its calls are not run. */
function isCutOffReply(reply: Message): boolean {
  return isReplyMessage(reply) && reply.finishReason === LENGTH_FINISH;
}

/**
 * The stored messages a request is built from: the run's messages, without the replies cut off at the length limit.
 * Those stay in the transcript, but they are partial and a retry replaces them, so they are never sent again. Leaving
 * them out also keeps two assistant messages from following each other in the request.
 */
function requestMessagesOf(sessionId: string): Message[] {
  return contextMessagesOf(messagesOf(sessionId)).filter((message) => !isCutOffReply(message));
}

/**
 * The history one request sends: the stored messages, then the tail as a user message when there is one. The tail is
 * for this request only. It is not stored or shown, and it comes last, so the prompt before it does not change when
 * the notes or the record do.
 */
export function historyWithTail(
  history: geniex.ChatMessage[],
  tail: string | null,
): geniex.ChatMessage[] {
  return tail === null ? history : [...history, { role: "user", content: tail }];
}

/**
 * Sends a step's request again after an empty reply. The model must still be the one the turn started on, as
 * at a step's start, so a change of model fails the turn here too.
 */
async function retryRequest(
  turn: Turn,
  overflowRetried: boolean,
  attempt: RequestAttempt,
): Promise<TurnEnd | null> {
  const model = await resolveModelRun(turn.sessionId);
  const fault = modelChangeFault(turn.modelId, model.modelId);
  if (fault) return { status: "failed", error: fault };
  return requestStep(turn, model, overflowRetried, attempt);
}

/** A failed request: a context overflow summarises and retries once; anything else ends the turn. */
async function onStreamFailure(
  turn: Turn,
  model: ModelRun,
  failure: SendFailure,
  overflowRetried: boolean,
): Promise<TurnEnd | null> {
  if (isContextOverflow(failure.error) && !overflowRetried && (await summarise(turn, model))) {
    return runStep(turn, true);
  }
  if (turn.stopRequested) return { status: "stopped" };
  turn.errorShown = true;
  showChatError(turn.sessionId, failure);
  return { status: "failed", error: failure.error };
}

/**
 * The end of a step from its reply. A reply cut off at the length limit fails the turn: it is not an answer, and
 * its calls (if any) do not run. A reply with calls runs them and the turn goes on, unless the stall guard ends
 * it. A reply with no call is the answer: the turn ends as done with its text. Each result is capped at the
 * model's result budget.
 */
async function handleReply(
  turn: Turn,
  reply: Message | undefined,
  model: ModelRun,
): Promise<TurnEnd | null> {
  if (turn.stopRequested) {
    answerPendingCalls(turn.sessionId, cancelledOutcome());
    return { status: "stopped" };
  }
  if (!reply) return { status: "failed", error: EMPTY_REPLY_FAILURE };
  if (reply.finishReason === LENGTH_FINISH) return { status: "failed", error: CUT_OFF_FAILURE };
  const calls = reply.toolCalls ?? [];
  if (calls.length === 0)
    return { status: "done", answer: parseThinking(reply.content).answer.trim() };
  return runCalls(turn, calls, resultBudgetChars(model.contextWindow));
}

function lastReply(messages: Message[]): Message | undefined {
  const replies = messages.filter(isReplyMessage);
  return replies[replies.length - 1];
}

/** Asks the model to stop: the reply in progress and any summary. Best effort; the loop ends at its next check. */
export async function interruptModel(): Promise<void> {
  try {
    await geniex.cancelChatCompletion();
  } catch (err) {
    console.warn("[dispatch] Could not cancel the reply:", err);
  }
  try {
    await stopSummary();
  } catch (err) {
    console.warn("[dispatch] Could not stop the summary:", err);
  }
}
