import type { ServerLogLine } from "../types";

/**
 * Pure rules for the lines of the live server log: the backlog from the backend and the `server-log` events
 * can overlap, so a line is kept only once and the view holds the newest lines. No state and no I/O here.
 */

/** Matches the backend's live buffer, so the view never holds more lines than the backend sends. */
export const MAX_LIVE_LINES = 2000;

/**
 * The lines after merging `incoming` onto the end of `base`. A line whose `seq` is not past the last kept line is
 * already there and is skipped. The result keeps the newest `MAX_LIVE_LINES`.
 */
export function mergeLiveLines(
  base: readonly ServerLogLine[],
  incoming: readonly ServerLogLine[],
): ServerLogLine[] {
  const merged = [...base];
  for (const line of incoming) {
    const last = merged[merged.length - 1];
    if (last && line.seq <= last.seq) continue;
    merged.push(line);
  }
  return merged.length > MAX_LIVE_LINES ? merged.slice(-MAX_LIVE_LINES) : merged;
}
