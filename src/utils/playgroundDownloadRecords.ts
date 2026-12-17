import type { PlaygroundDownloadRecord } from "../types";

/** What the Playground downloads read holds: whether it has finished, the records, and the first failure. */
export interface PlaygroundDownloadsState {
  status: "loading" | "ready" | "error";
  records: PlaygroundDownloadRecord[];
  error: unknown;
}

/** The state before the first read. */
export const LOADING_PLAYGROUND_DOWNLOADS: PlaygroundDownloadsState = {
  status: "loading",
  records: [],
  error: null,
};

/** One finished read: the records, or the error that stopped it. */
export type PlaygroundDownloadsRead =
  | { ok: true; records: PlaygroundDownloadRecord[] }
  | { ok: false; error: unknown };

/**
 * The state after a read. A read that fails keeps the records of the last good read, so the list is not emptied,
 * and the failure is still reported.
 */
export function afterPlaygroundDownloadsRead(
  previous: PlaygroundDownloadsState,
  read: PlaygroundDownloadsRead,
): PlaygroundDownloadsState {
  if (read.ok) return { status: "ready", records: read.records, error: null };
  return { status: "error", records: previous.records, error: read.error };
}
