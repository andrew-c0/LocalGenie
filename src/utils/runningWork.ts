import type { AppUpdateStatus } from "../stores/appUpdateStore";
import type { DownloadItem } from "../stores/downloadStore";
import type { DispatchTask } from "../types";
import type { DispatchTitles } from "./dispatchTask";

/**
 * What is running now: the one list of running work. The hook `useRunningWork` (shown on screen) and
 * `readRunningWork` (read at the moment of a quit or close request) both fill it from the stores. Each prompt
 * derives its own lines from it: `exitBlockers` for quitting, `appUpdateBlockers` for an app update.
 * Idle models and servers are not part of it.
 */
export interface RunningWork {
  /** Every item in the Downloads drawer. Only the active ones count, and a runtime install is one of them. */
  downloads: readonly DownloadItem[];
  dispatchTasks: readonly DispatchTask[];
  /** The title of each Dispatch conversation by session id (its renamed or first-message title). */
  dispatchTitles: DispatchTitles;
  /** The chat store is streaming a reply. A Dispatch turn streams through it too. */
  chatStreaming: boolean;
  /** The chat store is writing a conversation summary. */
  chatCompacting: boolean;
  benchmarkRunning: boolean;
  playgroundImageJob: boolean;
  playgroundSpeechJob: boolean;
  ocrJob: boolean;
  /** A runtime is being uninstalled from its card. */
  runtimeUninstalling: boolean;
  /** An app update is being downloaded or installed. */
  appUpdateBusy: boolean;
}

/** True while an app update downloads or installs (not while it checks). */
export function isAppUpdateWorking(status: AppUpdateStatus): boolean {
  return status === "downloading" || status === "installing";
}
