import { useState } from "react";
import { forceStopServerAndReset } from "../../../services/modelLoad";
import {
  STOP_SERVER_FAILED_TITLE,
  STOP_SERVER_TITLE,
  stopServerSuccessBody,
} from "../../../utils/serverStop";
import { toast } from "../../../utils/toast";
import { reportIfToolBusy } from "../../../utils/toolBusyToast";

/** Stops the server from the logs card, with a toast for the outcome. `stopping` is true while the stop runs. */
export function useForceStopServer() {
  const [stopping, setStopping] = useState(false);

  const forceStop = async () => {
    setStopping(true);
    try {
      const result = await forceStopServerAndReset();
      toast.success(STOP_SERVER_TITLE, stopServerSuccessBody(result) ?? undefined);
    } catch (err) {
      if (reportIfToolBusy(err)) return;
      toast.error(STOP_SERVER_FAILED_TITLE, String(err));
    } finally {
      setStopping(false);
    }
  };

  return { stopping, forceStop };
}
