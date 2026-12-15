import { invoke } from "@tauri-apps/api/core";
import type { ApprovalToastEvent } from "../types";
import { listenEvent } from "./events";

export const APPROVAL_TOAST_ACTION_EVENT = "approval-toast-action";

/**
 * Shows a Windows toast with Approve and Deny buttons for a tool approval. The backend shows it only while the
 * window is hidden, minimized or not focused, and resolves to true when it was shown. A toast is a convenience,
 * so a failure is only logged: the question stays open in the app. Never throws.
 */
export async function showApprovalToast(
  requestId: string,
  title: string,
  body: string,
): Promise<boolean> {
  try {
    return await invoke<boolean>("approval_toast_show", { requestId, title, body });
  } catch (err) {
    console.warn("[approvalToast] Could not show the approval toast:", err);
    return false;
  }
}

/** Listens for the buttons clicked on approval toasts. Resolves to the function that stops listening. */
export function listenApprovalToastActions(
  handler: (event: ApprovalToastEvent) => void,
): Promise<() => void> {
  return listenEvent<ApprovalToastEvent>(APPROVAL_TOAST_ACTION_EVENT, handler);
}
