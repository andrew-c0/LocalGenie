import type { ForceStopResult } from "../types";
import type { RunningWork } from "./runningWork";

/**
 * Stopping the server cuts off whatever uses it. Pure rules for the Stop server button, no state and no I/O.
 */

export const STOP_SERVER_TITLE = "Server stopped";
export const STOP_SERVER_FAILED_TITLE = "Could not stop the server";

/**
 * Why the Stop server button is locked, or null when nothing uses the server. Checked in the order the user is most
 * likely to need to know: a chat reply first, then a Dispatch turn, a summary, a benchmark run and a Playground OCR job.
 */
export function stopServerBlockedReason(work: RunningWork): string | null {
  if (work.chatStreaming)
    return "A chat reply is streaming. Wait for it to finish, or stop it in the chat.";
  if (work.dispatchTasks.some((task) => task.status === "running")) {
    return "A Dispatch turn is running. Wait for it to finish.";
  }
  if (work.chatCompacting) return "A conversation summary is being written. Wait for it to finish.";
  if (work.benchmarkRunning) return "A benchmark run is using the server. Wait for it to finish.";
  if (work.ocrJob) return "A Playground OCR job is using the server. Wait for it to finish.";
  return null;
}

/** The body of the success toast: names an outside server when one was stopped too. Null when there is nothing to add. */
export function stopServerSuccessBody(result: ForceStopResult): string | null {
  if (result.stoppedExternal <= 0) return null;
  if (result.stoppedExternal === 1) return "Also stopped an outside server.";
  return `Also stopped ${result.stoppedExternal} outside servers.`;
}
