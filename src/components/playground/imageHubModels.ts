import { addImageHubModel } from "../../services/playground";
import { usePlaygroundStore } from "../../stores/playgroundStore";
import type { ImageHubFamily } from "../../types";
import { networkErrorMessage, SERVICE_NAMES } from "../../utils/networkError";
import { toast } from "../../utils/toast";
import { beginPlaygroundDownload } from "../shell/DownloadDrawer/playgroundDownloads";
import { refreshImageCatalog } from "./refreshImageCatalog";

/** One GGUF file of a Hugging Face repo, as the user picked it on the repo's page. */
export interface ImageHubDownload {
  repo: string;
  fileName: string;
  sizeBytes: number;
  family: ImageHubFamily;
}

/** Lists the file as an image model. Resolves to its id, or null after a toast (the user is waiting on it). */
async function listImageHubModel(request: ImageHubDownload): Promise<string | null> {
  try {
    return await addImageHubModel(request);
  } catch (err) {
    toast.error(
      "Could not add the model",
      `${request.repo}: ${networkErrorMessage(err, SERVICE_NAMES.huggingFace)}`,
    );
    return null;
  }
}

/**
 * Downloads one GGUF file of a Hugging Face repo as a Playground image model: the file is listed first, the image
 * catalog is read again, then the Playground's own image download runs through the drawer. Resolves true when the
 * download is queued.
 */
export async function downloadHubImageVariant(request: ImageHubDownload): Promise<boolean> {
  const modelId = await listImageHubModel(request);
  if (!modelId) return false;
  await refreshImageCatalog();
  const name =
    usePlaygroundStore.getState().models?.find((model) => model.id === modelId)?.name ??
    request.fileName;
  beginPlaygroundDownload({ kind: "image", modelId, name });
  return true;
}
