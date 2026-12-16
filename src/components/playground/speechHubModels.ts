import { addSpeechHubModel } from "../../services/playground";
import { useSpeechStore } from "../../stores/speechStore";
import type { SpeechHubKind, SpeechHubRelease } from "../../types";
import { errorMessage } from "../../utils/errorMessage";
import { toast } from "../../utils/toast";
import { beginPlaygroundDownload } from "../shell/DownloadDrawer/playgroundDownloads";
import { refreshSpeechCatalog } from "./refreshSpeechCatalog";

/**
 * Lists the release asset as a speech model of its kind. Resolves to its id, or null after a toast (the user is
 * waiting on it).
 */
async function listSpeechHubModel(
  release: SpeechHubRelease,
  kind: SpeechHubKind,
): Promise<string | null> {
  try {
    return await addSpeechHubModel({
      assetName: release.assetName,
      sizeBytes: release.sizeBytes,
      kind,
    });
  } catch (err) {
    toast.error(
      "Could not add the model",
      `${release.name}: ${errorMessage(err, "The model could not be listed.")}`,
    );
    return null;
  }
}

/**
 * Downloads a sherpa-onnx release asset of the list `kind` as a Playground speech model: the asset is listed first,
 * the speech catalog is read again, then the Playground's own speech download runs through the drawer. An asset the
 * app cannot run is not listed. Resolves true when the download is queued.
 */
export async function downloadSpeechHubRelease(
  release: SpeechHubRelease,
  kind: SpeechHubKind,
): Promise<boolean> {
  if (release.unsupportedReason !== null) return false;
  const modelId = await listSpeechHubModel(release, kind);
  if (!modelId) return false;
  await refreshSpeechCatalog();
  const name =
    useSpeechStore.getState().models?.find((model) => model.id === modelId)?.name ?? release.name;
  beginPlaygroundDownload({ kind: "speech", modelId, name });
  return true;
}
