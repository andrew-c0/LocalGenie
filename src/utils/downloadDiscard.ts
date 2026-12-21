import type { DownloadItem, DownloadStatus } from "../stores/downloadStore";
import { formatBytes } from "./format";

// Pure rules for deleting a download's files from the drawer: what a card offers, and when deleting asks first.

/** A discard asks first once this many bytes are on disk: a large partial file takes long to download again. */
export const DISCARD_CONFIRM_BYTES = 100 * 1024 * 1024;

/** True while the download's transfer or install is running (it has a backend run to stop). */
export function isRunningStatus(status: DownloadStatus): boolean {
  return status === "downloading" || status === "importing";
}

/**
 * True when the entry may have files on disk to delete: a partial file, or finished files a retry would
 * reuse. A finished download has nothing left to delete; its files were imported or removed.
 */
export function hasFilesToDiscard(item: Pick<DownloadItem, "status">): boolean {
  return item.status !== "finished";
}

/**
 * True when deleting the entry's files asks first: the file is large and can be resumed (bytes are on
 * disk). A small partial is deleted at once.
 */
export function discardNeedsConfirm(item: Pick<DownloadItem, "status" | "received">): boolean {
  return hasFilesToDiscard(item) && item.received >= DISCARD_CONFIRM_BYTES;
}

/**
 * How a discard runs. A running entry is stopped by the backend first, and only after that succeeds is the
 * card dropped. Any other entry (queued, paused, failed) has no run: it is dropped first, so no queue run or
 * automatic retry can start it again while its files are deleted.
 */
export type DiscardOrder = "stop-then-drop" | "drop-then-delete";

export function discardOrderOf(item: Pick<DownloadItem, "status">): DiscardOrder {
  return isRunningStatus(item.status) ? "stop-then-drop" : "drop-then-delete";
}

/** The confirmation text for deleting a large entry's files. Names the size and what is lost. */
export function discardConfirmText(item: Pick<DownloadItem, "label" | "received">): {
  title: string;
  message: string;
} {
  return {
    title: "Delete downloaded files?",
    message: `${item.label} has ${formatBytes(item.received)} on disk. Deleting removes those files, and the download cannot be resumed.`,
  };
}
