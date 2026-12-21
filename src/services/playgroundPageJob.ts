import { notEnoughMemoryText, restoreFailedNote } from "../utils/appToolText";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";
import { type JobEvent, type JobWaitEnd, runPlaygroundJob } from "./playgroundJobWait";
import { loadToolSwapPolicy } from "./playgroundToolSettings";
import { runToolJob, type ToolJobOutcome } from "./toolModelSwap";

/**
 * Runs one Playground page job (text to image, image to image, upscaling, speech) through the swap manager, the same
 * way the tool jobs run: the chat model is unloaded before the job when the policy needs the memory, and reloaded after
 * it, whatever the job ended with. The page starts the job and shows its progress and result (the Playground's event
 * listeners store them); this wrapper only waits for the job's end report and says how the wait ended.
 */

/** The session the page jobs queue under. A page has no conversation, so its waiting phase is shown nowhere. */
const PAGE_SESSION_ID = "playground";

/** A page job has no time limit: the user stops it. */
const NO_TIME_LIMIT_MS = Number.POSITIVE_INFINITY;

/** Jobs the user has stopped. A stopped job that has not started never starts; a started one is cancelled by its wait. */
const stoppedJobIds = new Set<string>();

export interface PageJob {
  jobId: string;
  /** The job as a noun phrase, for the requests that wait for it (e.g. "image generation"). */
  label: string;
  /** The model's name, for the memory text. */
  modelName: string;
  /** Size of the model's files, in bytes. Decides whether the chat model is freed. */
  modelBytes: number;
  /** The event that reports the job's end. The page's listeners store the report. */
  doneEvent: string;
  /** Starts the job. Rejects with the backend's message when the start is refused. */
  start: () => Promise<void>;
  /** Stops a started job. The backend then reports its end. */
  cancel: () => Promise<void>;
}

/**
 * How a page job ended, as the page sees it. `reported`: the job sent its end report, which the page's listeners have
 * stored. `stopped`: the user stopped it before it reported. `failed`: it never ran (refused, blocked by memory, or its
 * start or events failed), so the page must record the reason itself.
 */
export type PageJobEnd =
  { kind: "reported" } | { kind: "stopped" } | { kind: "failed"; message: string };

/** Marks a page job as stopped by the user. Its wait cancels it when it has started, or never starts it. */
export function stopPageJob(jobId: string): void {
  stoppedJobIds.add(jobId);
}

/** Runs one page job after the tool jobs ahead of it. Never rejects: a failure is the job's `failed` end. */
export async function runPlaygroundPageJob(job: PageJob): Promise<PageJobEnd> {
  const isStopped = () => stoppedJobIds.has(job.jobId);
  try {
    const outcome = await runToolJob<JobWaitEnd<JobEvent>>({
      sessionId: PAGE_SESSION_ID,
      label: job.label,
      modelBytes: job.modelBytes,
      policy: await loadToolSwapPolicy(),
      isStopped,
      run: () =>
        runPlaygroundJob<JobEvent, JobEvent>({
          jobId: job.jobId,
          progressEvent: null,
          doneEvent: job.doneEvent,
          start: job.start,
          cancel: job.cancel,
          // A refused start is the page's failure, shown at once, as it was before the swap manager.
          isBusyError: () => false,
          onWaiting: () => undefined,
          isStopped,
          timeLimitMs: NO_TIME_LIMIT_MS,
        }),
    });
    return endOfOutcome(outcome, job);
  } catch (err) {
    return { kind: "failed", message: errorMessage(err) };
  } finally {
    stoppedJobIds.delete(job.jobId);
  }
}

function endOfOutcome(outcome: ToolJobOutcome<JobWaitEnd<JobEvent>>, job: PageJob): PageJobEnd {
  switch (outcome.kind) {
    case "stopped":
      return { kind: "stopped" };
    case "blocked":
      return {
        kind: "failed",
        message: notEnoughMemoryText(job.modelName, outcome.neededBytes, outcome.freeBytes),
      };
    case "ran":
      if (outcome.restoreError) {
        const { modelName, message } = outcome.restoreError;
        toast.error(
          "Chat model not reloaded",
          `${restoreFailedNote(modelName, message)} Load it from the model selector in the header.`,
        );
      }
      return endOfWait(outcome.value);
  }
}

function endOfWait(end: JobWaitEnd<JobEvent>): PageJobEnd {
  switch (end.kind) {
    case "reported":
      return { kind: "reported" };
    case "gaveUp":
      // Without a time limit, only a stop ends the wait without a report.
      return { kind: "stopped" };
    case "failed":
      return { kind: "failed", message: end.message };
  }
}
