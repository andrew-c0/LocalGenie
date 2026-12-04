import { isDownloadActive } from "../stores/downloadStore";
import { cutChars, isWorking, TITLE_MAX_CHARS } from "./dispatchTask";
import type { RunningWork } from "./runningWork";

/**
 * The lines the app-update prompt lists, for the confirmation before an update restarts the app. Derived from the
 * same running work as the quit prompt, with this prompt's own wording. Empty when nothing runs. Each Dispatch
 * conversation that works or waits for approval is named, since the restart stops it; its turn streams through the
 * chat store, so the chat line is left out while one works.
 */
export function appUpdateBlockers(work: RunningWork): string[] {
  const lines: string[] = [];
  const workingTasks = work.dispatchTasks.filter((task) => isWorking(task.status));
  for (const task of workingTasks) {
    const state = task.status === "needs_you" ? "waiting for your approval" : "working";
    lines.push(`Dispatch conversation "${cutChars(task.goal, TITLE_MAX_CHARS)}" is ${state}.`);
  }
  if (work.chatStreaming && workingTasks.length === 0) lines.push("A chat reply is streaming.");
  if (work.playgroundImageJob) lines.push("A Playground image job is running.");
  if (work.playgroundSpeechJob) lines.push("A Playground speech job is running.");
  if (work.ocrJob) lines.push("An OCR job is running.");
  if (work.benchmarkRunning) lines.push("A benchmark run is in progress.");
  for (const download of work.downloads) {
    if (isDownloadActive(download.status))
      lines.push(`Downloading or importing ${download.label}.`);
  }
  if (work.runtimeUninstalling) lines.push("A runtime is being uninstalled.");
  return lines;
}
