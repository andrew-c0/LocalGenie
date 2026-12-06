import type { AttachmentRef, ToolStatus } from "../types";
import { WAITING_FOR_PLAYGROUND_PHASE } from "../utils/appToolPhase";
import {
  isOutOfMemoryMessage,
  isRuntimeMissingMessage,
  isSlotBusyMessage,
  notEnoughMemoryText,
  outOfMemoryAfterUnloadText,
  outOfMemoryNoChatModelText,
  restoreFailedNote,
  runtimeMissingToolText,
  timedOutText,
} from "../utils/appToolText";
import { errorMessage } from "../utils/errorMessage";
import { TOOL_TEXT } from "../utils/toolLoop";
import { type JobEvent, type JobWaitEnd, runPlaygroundJob } from "./playgroundJobWait";
import { loadToolSwapPolicy } from "./playgroundToolSettings";
import { runToolJob, type ToolJobOutcome } from "./toolModelSwap";

/**
 * Runs one Playground job for an app tool call through the swap manager, and turns how it ended into the tool's
 * result. Shared by the image, speech, transcription and OCR tools. A job can run on its own GenieX server (the OCR
 * tool): the server starts for the job and stops after it.
 */

/** What a tool job returns to the conversation: the status and the text the model reads, plus files to show. */
export interface ToolJobResult {
  status: ToolStatus;
  content: string;
  /** Files the user sees or plays with the tool row. The model does not receive them. */
  displayAttachments?: AttachmentRef[];
  /** True when the text the model reads was cut to the result budget. */
  truncated?: boolean;
}

/** A server a job runs on, started before the job and stopped after it (the OCR tool's second GenieX server). */
export interface JobServerPlan {
  /** The phase shown while the server starts. */
  startingPhase: string;
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

/** The backend's job pieces and the texts of one tool job, shared by the tools' runners. */
export interface PlaygroundToolPlan<P extends JobEvent, D extends JobEvent> {
  /** The tool's name, for the texts that name the tool. */
  toolName: string;
  sessionId: string;
  /** The job as a noun phrase, for the requests that wait for it. */
  label: string;
  isStopped: () => boolean;
  /** The model's name, for the memory text. */
  modelName: string;
  modelBytes: number;
  timeLimitMs: number;
  jobId: string;
  /** The event that reports progress, or null for a job that reports none. */
  progressEvent: string | null;
  doneEvent: string;
  start: () => Promise<void>;
  cancel: () => Promise<void>;
  /** The phase text of one progress report. Unused when the job has no progress event. */
  progressText?: (progress: P) => string;
  /** The phase shown once the job is running, for a job that reports no progress. */
  jobPhase?: string;
  /** The result of the job's end report. */
  describeEnd: (payload: D) => ToolJobResult;
  /** The error text of the job's end report, or null when it has none. Read to tell an out-of-memory end. */
  errorOf: (payload: D) => string | null | undefined;
  failedText: (message: string) => string;
  /** The server the job runs on, when it is not the main server. */
  server?: JobServerPlan;
}

export const CANCELLED_RESULT: ToolJobResult = {
  status: "cancelled",
  content: TOOL_TEXT.cancelled,
};

const MINUTE_MS = 60 * 1000;

/** Runs one Playground job through the swap manager, and turns how it ended into the tool's result. Never rejects. */
export async function runPlaygroundTool<P extends JobEvent, D extends JobEvent>(
  plan: PlaygroundToolPlan<P, D>,
): Promise<ToolJobResult> {
  try {
    const outcome = await runToolJob<JobWaitEnd<D>>({
      sessionId: plan.sessionId,
      label: plan.label,
      modelBytes: plan.modelBytes,
      policy: await loadToolSwapPolicy(),
      isStopped: plan.isStopped,
      ranOutOfMemory: (end) => endRanOutOfMemory(end, plan.errorOf),
      run: ({ reportPhase }) => runJobOnServer(plan, reportPhase),
    });
    return resultOfOutcome(outcome, plan);
  } catch (err) {
    return {
      status: "error",
      content: failureContent(plan.toolName, errorMessage(err), plan.failedText),
    };
  }
}

/**
 * Waits for the job, on its own server when the plan has one. The server is stopped after the wait whatever it
 * ended with; when it cannot start, the job never runs and the start's reason is the failure.
 */
async function runJobOnServer<P extends JobEvent, D extends JobEvent>(
  plan: PlaygroundToolPlan<P, D>,
  reportPhase: (phase: string) => void,
): Promise<JobWaitEnd<D>> {
  const wait = () => {
    if (plan.jobPhase) reportPhase(plan.jobPhase);
    return runPlaygroundJob<P, D>({
      jobId: plan.jobId,
      progressEvent: plan.progressEvent,
      doneEvent: plan.doneEvent,
      start: plan.start,
      cancel: plan.cancel,
      isBusyError: isSlotBusyMessage,
      onProgress: (progress) => showProgress(plan, progress, reportPhase),
      onWaiting: () => reportPhase(WAITING_FOR_PLAYGROUND_PHASE),
      isStopped: plan.isStopped,
      timeLimitMs: plan.timeLimitMs,
    });
  };
  const server = plan.server;
  if (!server) return wait();
  reportPhase(server.startingPhase);
  await server.start();
  try {
    return await wait();
  } finally {
    await stopServerQuietly(server.stop);
  }
}

/** Shows one progress report as its phase text. */
function showProgress<P extends JobEvent, D extends JobEvent>(
  plan: PlaygroundToolPlan<P, D>,
  progress: P,
  reportPhase: (phase: string) => void,
): void {
  if (plan.progressText) reportPhase(plan.progressText(progress));
}

async function stopServerQuietly(stop: () => Promise<void>): Promise<void> {
  try {
    await stop();
  } catch (err) {
    console.warn("[tools] Could not stop the tool's server:", err);
  }
}

/** True when the job's end says it ran out of memory: its end report's error text, or the wait's failure message. */
function endRanOutOfMemory<D extends JobEvent>(
  end: JobWaitEnd<D>,
  errorOf: (payload: D) => string | null | undefined,
): boolean {
  switch (end.kind) {
    case "reported":
      return isOutOfMemoryMessage(errorOf(end.payload) ?? "");
    case "failed":
      return isOutOfMemoryMessage(end.message);
    case "gaveUp":
      return false;
  }
}

/**
 * The sentence that leads a result when the job ran out of memory even though the free memory allowed it: the chat
 * model was unloaded for the job too, or there was none to unload. Null when the job did not run out of memory, or
 * the chat model stayed loaded (the user stopped the call before the retry).
 */
function outOfMemoryLead<D extends JobEvent>(
  outcome: Extract<ToolJobOutcome<JobWaitEnd<D>>, { kind: "ran" }>,
  plan: { modelName: string; errorOf: (payload: D) => string | null | undefined },
): string | null {
  if (!endRanOutOfMemory(outcome.value, plan.errorOf)) return null;
  if (outcome.chatModel === "unloaded") return outOfMemoryAfterUnloadText(plan.modelName);
  if (outcome.chatModel === "none") return outOfMemoryNoChatModelText(plan.modelName);
  return null;
}

/** The tool result of a manager outcome: a stop, a memory block, or the job's end with any restore note. */
function resultOfOutcome<P extends JobEvent, D extends JobEvent>(
  outcome: ToolJobOutcome<JobWaitEnd<D>>,
  plan: PlaygroundToolPlan<P, D>,
): ToolJobResult {
  if (outcome.kind === "stopped") return CANCELLED_RESULT;
  if (outcome.kind === "blocked") {
    return {
      status: "error",
      content: notEnoughMemoryText(plan.modelName, outcome.neededBytes, outcome.freeBytes),
    };
  }
  const result = withLead(resultOfEnd(outcome.value, plan), outOfMemoryLead(outcome, plan));
  const restore = outcome.restoreError;
  if (!restore) return result;
  const note = restoreFailedNote(restore.modelName, restore.message);
  return { ...result, content: `${result.content} ${note}` };
}

/** Puts a sentence before a result's text, the raw log stays after it. A null sentence leaves the result as it is. */
function withLead(result: ToolJobResult, lead: string | null): ToolJobResult {
  if (lead === null) return result;
  return { ...result, content: `${lead} ${result.content}` };
}

/** The tool result of how the wait for the job ended. */
function resultOfEnd<P extends JobEvent, D extends JobEvent>(
  end: JobWaitEnd<D>,
  plan: PlaygroundToolPlan<P, D>,
): ToolJobResult {
  switch (end.kind) {
    case "reported": {
      const described = plan.describeEnd(end.payload);
      const timedOut = end.cancelledBy === "timeout" && described.status === "cancelled";
      return timedOut ? timedOutResult(plan) : described;
    }
    case "gaveUp":
      return end.reason === "stopped" ? CANCELLED_RESULT : timedOutResult(plan);
    case "failed":
      return {
        status: "error",
        content: failureContent(plan.toolName, end.message, plan.failedText),
      };
  }
}

function timedOutResult<P extends JobEvent, D extends JobEvent>(
  plan: PlaygroundToolPlan<P, D>,
): ToolJobResult {
  return { status: "error", content: timedOutText(Math.round(plan.timeLimitMs / MINUTE_MS)) };
}

/**
 * The text of a failure. A runtime that is not installed is named with where to install it; any other failure uses
 * the tool's own failure text.
 */
export function failureContent(
  toolName: string,
  message: string,
  failedText: (message: string) => string,
): string {
  return isRuntimeMissingMessage(message)
    ? runtimeMissingToolText(toolName, message)
    : failedText(message);
}

/** The error result of a tool call that threw before or outside its job. Never throws. */
export function toolFailure(
  toolName: string,
  err: unknown,
  failedText: (message: string) => string,
): ToolJobResult {
  return { status: "error", content: failureContent(toolName, errorMessage(err), failedText) };
}
