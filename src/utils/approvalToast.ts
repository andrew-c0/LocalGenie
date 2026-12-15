import { type ApprovalDecision, useToolApprovalStore } from "../stores/toolApprovalStore";
import type { ApprovalToastAction, ApprovalToastEvent } from "../types";

const DECISION_OF_ACTION: Record<ApprovalToastAction, ApprovalDecision> = {
  allow: "once",
  deny: "deny",
};

/**
 * The answer a toast click gives to its approval, or null when that approval is no longer open (the user
 * answered in the app first, or it timed out). A null answer is ignored, so a late click does nothing.
 */
export function decisionForToast(
  event: ApprovalToastEvent,
  openRequestIds: readonly string[],
): ApprovalDecision | null {
  if (!openRequestIds.includes(event.requestId)) return null;
  return DECISION_OF_ACTION[event.action];
}

/** Answers the approval a toast button belongs to, if it is still open. Nothing happens otherwise. */
export function answerToastRequest(event: ApprovalToastEvent): void {
  const { pending, resolveApproval } = useToolApprovalStore.getState();
  const decision = decisionForToast(
    event,
    pending.map((item) => item.request.id),
  );
  if (decision !== null) resolveApproval(event.requestId, decision);
}
