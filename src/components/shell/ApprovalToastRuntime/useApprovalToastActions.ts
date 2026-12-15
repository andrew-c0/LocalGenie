import { useEffect } from "react";
import { listenApprovalToastActions } from "../../../services/approvalToast";
import { answerToastRequest } from "../../../utils/approvalToast";

/** Answers tool approvals from the buttons on their toasts. Subscribes once for the app's lifetime. */
export function useApprovalToastActions(): void {
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listenApprovalToastActions(answerToastRequest)
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch((err: unknown) => {
        console.warn("[approvalToast] Could not listen for toast actions:", err);
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
}
