import { useToolJobStore } from "../stores/toolJobStore";
import type { ChatToolCall } from "../types";
import { initialRunSummary } from "../utils/runningTool";

/**
 * Shows a tool call as running in its conversation while `run` works on it. The call's row is in the tool-run card
 * from the start. The row is cleared when `run` ends, however it ends (a result, a stop, or an error).
 */
export async function withRunningCall<T>(
  sessionId: string,
  call: ChatToolCall,
  run: () => Promise<T>,
): Promise<T> {
  useToolJobStore.getState().startRunning(sessionId, {
    toolName: call.name,
    summary: initialRunSummary(call.name, call.arguments),
    startedAt: Date.now(),
  });
  try {
    return await run();
  } finally {
    useToolJobStore.getState().clearRunning(sessionId);
  }
}

/** Replaces the summary of a session's running call, once the call's arguments are final. */
export function setRunningSummary(sessionId: string, summary: string): void {
  useToolJobStore.getState().setRunningSummary(sessionId, summary);
}
