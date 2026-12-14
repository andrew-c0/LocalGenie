/** What the download of a model is doing now, and whether a Playground download is running elsewhere. */
export interface DownloadState {
  /** Why the GenieX CLI blocks the download (an OCR model needs it), or null. */
  cliLock: string | null;
  isDownloading: boolean;
  /** Another Playground download is queued or running. Downloads run one at a time. */
  isAnotherDownloading: boolean;
}

/**
 * Why a model's download cannot start now, or null when it can. The first reason that applies is the one
 * the user reads: the missing CLI, this model's own download, then another download.
 */
export function downloadBlockedReason(state: DownloadState): string | null {
  if (state.cliLock !== null) return state.cliLock;
  if (state.isDownloading) return "This model is downloading";
  if (state.isAnotherDownloading) return "Another Playground download is running";
  return null;
}

/** Why a model's delete cannot run now, or null: the missing CLI first, then a delete already running. */
export function deleteBlockedReason(state: {
  cliLock: string | null;
  isDeleting: boolean;
}): string | null {
  if (state.cliLock !== null) return state.cliLock;
  return state.isDeleting ? "This model is being deleted" : null;
}
