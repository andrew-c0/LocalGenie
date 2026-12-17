import { useToolApprovalStore } from "../stores/toolApprovalStore";

// Stop marks for a chat's tool loop: set by Stop, cleared when the next send starts.

/** Sessions whose tool loop the user stopped. A send clears its session's mark when it starts. */
const stoppedSessions = new Set<string>();

/** Starts a send. Clears the session's stop mark, so a Stop pressed during an earlier send does not end this one. */
export function beginToolRun(sessionId: string): void {
  stoppedSessions.delete(sessionId);
}

/**
 * Stops a chat's tool loop: no further request or tool call runs, and its pending approvals are
 * cancelled. Safe when no loop runs; the mark is cleared when the next send starts.
 */
export function abortToolLoop(sessionId: string): void {
  stoppedSessions.add(sessionId);
  useToolApprovalStore.getState().cancelApprovalsFor(sessionId);
}

/** True once the user has stopped the chat's tool loop. A request waiting for the server checks it too. */
export function isStopped(sessionId: string): boolean {
  return stoppedSessions.has(sessionId);
}
