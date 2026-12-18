import * as db from "../../../services/database";
import { startConfiguredServer } from "../../../services/modelLoad";
import { useModelStore } from "../../../stores/modelStore";
import { useOcrStore } from "../../../stores/ocrStore";
import { errorMessage } from "../../../utils/errorMessage";
import { OCR_SERVER_START_FAILED } from "../../../utils/ocrText";
import { toast } from "../../../utils/toast";
import { reportIfToolBusy } from "../../../utils/toolBusyToast";

/**
 * Starts the GenieX server OCR runs on, the way the model loader does: the saved server settings and the
 * configured port. Called when an OCR model is selected. It does nothing while the server runs or is
 * already starting. The server reads OCR's compute choices with each job, so they are not passed here.
 * A failure is a toast; the panel's status line shows the server as stopped until it is selected again.
 */
export async function startOcrServer(): Promise<void> {
  const ocr = useOcrStore.getState();
  if (ocr.serverStarting || useModelStore.getState().serverStatus.running) return;

  ocr.setServerStarting(true);
  try {
    const serverSettings = await db.getServerSettings();
    await startConfiguredServer(serverSettings);
  } catch (err) {
    if (reportIfToolBusy(err)) return;
    toast.error(OCR_SERVER_START_FAILED, errorMessage(err));
  } finally {
    useOcrStore.getState().setServerStarting(false);
  }
}
