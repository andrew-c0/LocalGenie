import { useApprovalToastActions } from "./useApprovalToastActions";

/**
 * Lets the buttons on an approval toast answer the approval. Mounted by the main layout, so a click works on any
 * page. It renders nothing.
 */
export function ApprovalToastRuntime() {
  useApprovalToastActions();
  return null;
}
