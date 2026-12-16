import { openExternal } from "../../services/system";
import { errorMessage } from "../../utils/errorMessage";
import { toast } from "../../utils/toast";

/** Opens a sherpa-onnx release page (the speech tool's list) in the system browser, as an external link does. */
export function openSpeechHubReleasesPage(url: string): void {
  openExternal(url).catch((err: unknown) => toast.error("Could not open link", errorMessage(err)));
}
