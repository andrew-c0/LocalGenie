/** The pause after the last change to a slider or a number field before it is written, for the settings drafts. */
export const SETTLE_DELAY_MS = 400;

/**
 * Saves a value on its own, without a Save button. `schedule` waits `delayMs` after the last change, and a newer
 * value replaces the one that waits, so a slider writes once when it settles. `commit` writes at once, for a switch
 * or a dropdown. `flush` writes a waiting value now (before a page is left or a model is switched), and `cancel`
 * drops it. Every write goes through `queue`, so the writes reach the disk in the order they were made.
 */
export interface AutoSaver<T> {
  /** Writes the value after the delay, unless another change arrives first. */
  schedule: (value: T) => void;
  /** Writes the value now. */
  commit: (value: T) => void;
  /** Writes the waiting value now, if there is one. */
  flush: () => void;
  /** Drops the waiting value without writing it. */
  cancel: () => void;
}

interface AutoSaverOptions<T> {
  /** Writes one value. Rejects when the write fails. */
  write: (value: T) => Promise<void>;
  /** The pause after the last change before a scheduled value is written. */
  delayMs: number;
  /** Runs the writes one after another. Share one queue between savers that write the same data. */
  queue: <R>(task: () => Promise<R>) => Promise<R>;
  /** Called with the error of a failed write. The caller keeps its value; the next change writes again. */
  onError: (error: unknown) => void;
}

/** Creates a saver. See the module comment for the rules. */
export function createAutoSaver<T>({
  write,
  delayMs,
  queue,
  onError,
}: AutoSaverOptions<T>): AutoSaver<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let waiting: { value: T } | null = null;

  const stopTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flush = () => {
    stopTimer();
    if (waiting === null) return;
    const { value } = waiting;
    waiting = null;
    queue(() => write(value)).catch(onError);
  };

  return {
    schedule: (value) => {
      waiting = { value };
      stopTimer();
      timer = setTimeout(flush, delayMs);
    },
    commit: (value) => {
      waiting = { value };
      flush();
    },
    flush,
    cancel: () => {
      stopTimer();
      waiting = null;
    },
  };
}
