import { dispatchTitleNow, useDispatchStore } from "../../stores/dispatchStore";
import { type ApprovalDecision, useToolApprovalStore } from "../../stores/toolApprovalStore";
import { useToolStore } from "../../stores/toolStore";
import type { ChatToolCall, DispatchStatus } from "../../types";
import { APPROVAL_TIMEOUT_MS } from "../../utils/dispatchGuards";
import { approvalNotice } from "../../utils/dispatchTask";
import { toolLabel } from "../../utils/toolLines";
import { showApprovalToast } from "../approvalToast";
import { requestToolApproval } from "../toolLoop";
import { findTask, type Turn, taskNamed } from "./state";

/**
 * Asks the user before a call of a tool set to Request approval runs in a Dispatch conversation. It uses the
 * chat's approval dialog. While the question is open the conversation reads Needs you, and a hidden window gets
 * a toast with Allow and Deny buttons. After the answer the status goes back to running. A stop that came before
 * the question is answered "cancel", so nothing waits for a dialog that will never be answered. A question no one
 * answers within `APPROVAL_TIMEOUT_MS` is "timeout", and so is every later question of the same turn, which is
 * refused at once.
 */
export async function askWhileNeedsYou(turn: Turn, call: ChatToolCall): Promise<ApprovalDecision> {
  if (turn.approvalTimedOut) return "timeout";
  const task = taskNamed(turn.taskId);
  await setTaskStatus(turn.taskId, "needs_you");
  try {
    if (turn.stopRequested) return "cancel";
    const requestId = crypto.randomUUID();
    const { title, body } = approvalNotice(dispatchTitleNow(task), labelOf(call.name));
    const answer = askWithTimeout(turn.sessionId, call, requestId);
    // The question is queued before the toast is shown, so a button click always finds it open.
    void showApprovalToast(requestId, title, body);
    const decision = await answer;
    if (decision === "timeout") turn.approvalTimedOut = true;
    return decision;
  } finally {
    await setTaskStatus(turn.taskId, "running");
  }
}

/**
 * Puts the question to the user. Unless it is answered first, the request resolves as "timeout" after
 * `APPROVAL_TIMEOUT_MS`. The timer is cleared once the request is answered, cancelled or timed out.
 */
function askWithTimeout(
  sessionId: string,
  call: ChatToolCall,
  requestId: string,
): Promise<ApprovalDecision> {
  const timer = setTimeout(() => {
    useToolApprovalStore.getState().resolveApproval(requestId, "timeout");
  }, APPROVAL_TIMEOUT_MS);
  return requestToolApproval(sessionId, call, requestId).finally(() => clearTimeout(timer));
}

/** The tool's label as the dialog shows it, for the notice. */
function labelOf(name: string): string {
  const spec = useToolStore.getState().tools.find((tool) => tool.name === name);
  return toolLabel(name, spec?.serverName);
}

/**
 * Saves a conversation's status. A failed save is logged and the status is kept in the store, so the
 * conversation still shows the state the turn is in.
 */
async function setTaskStatus(taskId: string, status: DispatchStatus): Promise<void> {
  try {
    await useDispatchStore.getState().update(taskId, { status });
  } catch (err) {
    console.warn("[dispatch] Could not save a conversation's status:", err);
    const task = findTask(taskId);
    if (task) useDispatchStore.getState().applyTask({ ...task, status });
  }
}
