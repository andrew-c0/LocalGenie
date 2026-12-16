import { addUpscaleHubModel } from "../../services/playground";
import { usePlaygroundStore } from "../../stores/playgroundStore";
import type { UpscaleHubModel, UpscaleModel } from "../../types";
import { errorMessage } from "../../utils/errorMessage";
import { toast } from "../../utils/toast";
import { beginPlaygroundDownload } from "../shell/DownloadDrawer/playgroundDownloads";
import { downloadCatalogModel } from "./playgroundSelection";
import { refreshUpscaleCatalog } from "./refreshUpscaleCatalog";

/** The upscaling catalog's model with this id, or undefined while the catalog does not list it. */
function catalogModelOf(modelId: string): UpscaleModel | undefined {
  return usePlaygroundStore.getState().upscaleModels?.find((candidate) => candidate.id === modelId);
}

/**
 * Adds the repo file to the upscaling models. Resolves to its id, or null after a toast (the user is waiting on it).
 */
async function addUpscaleHubFile(model: UpscaleHubModel): Promise<string | null> {
  try {
    return await addUpscaleHubModel({ fileName: model.fileName, sizeBytes: model.sizeBytes });
  } catch (err) {
    toast.error(
      "Could not add the model",
      `${model.name}: ${errorMessage(err, "The model could not be listed.")}`,
    );
    return null;
  }
}

/**
 * Downloads a repo file as an upscaling model. A file the catalog already lists starts its download as a catalog
 * model does. Otherwise the file is listed first, the catalog is read again, then the download runs through the
 * drawer. A file the app cannot run is not listed. Resolves true when the download is queued.
 */
export async function downloadUpscaleHubModel(model: UpscaleHubModel): Promise<boolean> {
  if (model.unsupportedReason !== null) return false;
  const listed = catalogModelOf(model.modelId);
  if (listed) {
    downloadCatalogModel("upscale", listed);
    return true;
  }
  const modelId = await addUpscaleHubFile(model);
  if (!modelId) return false;
  await refreshUpscaleCatalog();
  const name = catalogModelOf(modelId)?.name ?? model.name;
  beginPlaygroundDownload({ kind: "upscale", modelId, name });
  return true;
}
