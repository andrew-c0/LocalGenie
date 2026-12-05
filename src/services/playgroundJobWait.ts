import { errorMessage } from "../utils/errorMessage";
import { listenEvent } from "./events";

/**
 * Runs one Playground job for a tool call: subscribes to its events, starts it, and waits for its end report. The
 * Playground has one slot per kind of job, so a start refused because the slot is busy is retried until it starts, the
 * user stops the call, or the time limit passes. A stop or a time limit cancels a started job.
 */

/** How often a waiting job checks for a stop or the time limit. */
export const STOP_POLL_MS = 500;
/** How long to wait before a refused start is tried again. */
export const BUSY_RETRY_MS = 2000;
/** How long a cancelled job may take to report its end before the wait gives up on it. */
export const CANCEL_GRACE_MS = 20_000;

/** Why the wait cancelled a job: the user stopped the call, or the job hit its time limit. */
export type CancelReason = "stopped" | "timeout";

/**
 * How the wait ended. `reported`: the job sent its end report, and `cancelledBy` says whether the wait had cancelled it.
 * `gaveUp`: the job never started, or was cancelled and did not report in time. `failed`: its start or its events failed.
 */
export type JobWaitEnd<D> =
  | { kind: "reported"; payload: D; cancelledBy: CancelReason | null }
  | { kind: "gaveUp"; reason: CancelReason }
  | { kind: "failed"; message: string };

/** An event the Playground sends for one job. */
export interface JobEvent {
  jobId: string;
}

export interface PlaygroundJobSpec<P extends JobEvent> {
  jobId: string;
  /** The event that reports progress, or null for a job that reports none (OCR). */
  progressEvent: string | null;
  doneEvent: string;
  /** Starts the job. Rejects with the backend's message when the start is refused. */
  start: () => Promise<void>;
  /** Stops the job. The backend then reports its end. */
  cancel: () => Promise<void>;
  /** True for a refused start that only means the Playground slot is taken, so the start is retried. */
  isBusyError: (message: string) => boolean;
  /** Called with each progress report. Not called for a job without a progress event. */
  onProgress?: (progress: P) => void;
  /** Called each time a refused start is about to be retried. */
  onWaiting: () => void;
  isStopped: () => boolean;
  timeLimitMs: number;
}

/** Waits for one Playground job. Resolves once, with how the wait ended. */
export function runPlaygroundJob<P extends JobEvent, D extends JobEvent>(
  spec: PlaygroundJobSpec<P>,
): Promise<JobWaitEnd<D>> {
  return new PlaygroundJobWait<P, D>(spec).run();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

class PlaygroundJobWait<P extends JobEvent, D extends JobEvent> {
  private readonly spec: PlaygroundJobSpec<P>;
  private readonly deadline: number;
  private readonly ended: Promise<JobWaitEnd<D>>;
  private resolveEnd: (end: JobWaitEnd<D>) => void = () => undefined;
  private readonly unlisteners: Array<() => void> = [];
  private settled = false;
  private started = false;
  private cancelledBy: CancelReason | null = null;
  private cancelledAt = 0;

  constructor(spec: PlaygroundJobSpec<P>) {
    this.spec = spec;
    this.deadline = Date.now() + spec.timeLimitMs;
    this.ended = new Promise((resolve) => {
      this.resolveEnd = resolve;
    });
  }

  async run(): Promise<JobWaitEnd<D>> {
    try {
      await this.subscribe();
    } catch (err) {
      this.unsubscribe();
      return { kind: "failed", message: errorMessage(err) };
    }
    const timer = setInterval(() => this.tick(), STOP_POLL_MS);
    void this.startWhenFree();
    try {
      return await this.ended;
    } finally {
      clearInterval(timer);
      this.unsubscribe();
    }
  }

  /** Subscribes before the start, so an end report sent at once is not missed. */
  private async subscribe(): Promise<void> {
    const progressEvent = this.spec.progressEvent;
    if (progressEvent !== null) {
      this.unlisteners.push(
        await listenEvent<P>(progressEvent, (progress) => {
          if (progress.jobId === this.spec.jobId) this.spec.onProgress?.(progress);
        }),
      );
    }
    this.unlisteners.push(
      await listenEvent<D>(this.spec.doneEvent, (payload) => {
        if (payload.jobId === this.spec.jobId) {
          this.settle({ kind: "reported", payload, cancelledBy: this.cancelledBy });
        }
      }),
    );
  }

  private unsubscribe(): void {
    for (const unlisten of this.unlisteners.splice(0)) unlisten();
  }

  /** Starts the job, retrying while the Playground slot is busy. Stops when the wait has ended or the job has started. */
  private async startWhenFree(): Promise<void> {
    while (!this.settled && this.endReason() === null) {
      try {
        await this.spec.start();
      } catch (err) {
        const message = errorMessage(err);
        if (!this.spec.isBusyError(message)) {
          this.settle({ kind: "failed", message });
          return;
        }
        this.spec.onWaiting();
        await delay(BUSY_RETRY_MS);
        continue;
      }
      this.started = true;
      // The wait ended while the start was in flight: the job now runs with nobody waiting for it, so cancel it.
      if (this.settled) void this.cancel();
      return;
    }
  }

  /** Checks for a stop or the time limit, and cancels a started job. Gives up on a cancelled job that stays silent. */
  private tick(): void {
    if (this.settled) return;
    if (this.cancelledBy !== null) {
      if (Date.now() - this.cancelledAt >= CANCEL_GRACE_MS) {
        this.settle({ kind: "gaveUp", reason: this.cancelledBy });
      }
      return;
    }
    const reason = this.endReason();
    if (reason === null) return;
    if (!this.started) {
      this.settle({ kind: "gaveUp", reason });
      return;
    }
    this.cancelledBy = reason;
    this.cancelledAt = Date.now();
    void this.cancel();
  }

  /** Why the wait should end now: the user stopped the call, or the time limit passed. Null while neither is true. */
  private endReason(): CancelReason | null {
    if (this.spec.isStopped()) return "stopped";
    return Date.now() >= this.deadline ? "timeout" : null;
  }

  private async cancel(): Promise<void> {
    try {
      await this.spec.cancel();
    } catch (err) {
      console.warn("[tools] Could not cancel a Playground job:", err);
    }
  }

  private settle(end: JobWaitEnd<D>): void {
    if (this.settled) return;
    this.settled = true;
    this.resolveEnd(end);
  }
}
