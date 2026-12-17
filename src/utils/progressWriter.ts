import { createTrailingThrottle, type TrailingThrottle } from "./trailingThrottle";

/** The least time between two store writes of one download's progress. */
export const PROGRESS_WRITE_MS = 250;

/**
 * Writes the progress of each download at most once per interval, always ending on its newest value. Progress
 * events can come many times a second; the bar needs only a few updates. `flush` writes the waiting value now
 * (before a status change the bar should follow). `finish` writes a final value now and drops the waiting one.
 * `cancel` drops the waiting one.
 */
export interface ProgressWriter<T> {
  push: (id: string, value: T) => void;
  flush: (id: string) => void;
  finish: (id: string, value: T) => void;
  cancel: (id: string) => void;
}

/** A progress writer that calls `write` for each download id, throttled per id. */
export function createProgressWriter<T>(
  write: (id: string, value: T) => void,
  intervalMs: number = PROGRESS_WRITE_MS,
): ProgressWriter<T> {
  const throttles = new Map<string, TrailingThrottle<T | null>>();

  const throttleOf = (id: string): TrailingThrottle<T | null> => {
    const existing = throttles.get(id);
    if (existing) return existing;
    const created = createTrailingThrottle<T | null>(
      null,
      (value) => {
        if (value !== null) write(id, value);
      },
      intervalMs,
    );
    throttles.set(id, created);
    return created;
  };

  return {
    push: (id, value) => throttleOf(id).push(value),
    flush: (id) => throttles.get(id)?.flush(),
    finish: (id, value) => {
      throttleOf(id).cancel();
      write(id, value);
    },
    cancel: (id) => throttles.get(id)?.cancel(),
  };
}
