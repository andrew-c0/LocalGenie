import { addOcrHubModel } from "../../services/playground";
import type { GGUFVariant } from "../../stores/downloadStore";
import { useDownloadStore } from "../../stores/downloadStore";
import { networkErrorMessage, SERVICE_NAMES } from "../../utils/networkError";
import { toast } from "../../utils/toast";
import { refreshOcrCatalog } from "./refreshOcrCatalog";

/**
 * Lists a Hugging Face repo among the OCR models, then re-reads the OCR catalog. Resolves true when the repo
 * is listed. A failure is a toast, since the user is waiting on it.
 */
export async function listHubModelForOcr(repo: string): Promise<boolean> {
  try {
    await addOcrHubModel(repo);
  } catch (err) {
    toast.error(
      "Could not use the model for OCR",
      `${repo}: ${networkErrorMessage(err, SERVICE_NAMES.huggingFace)}`,
    );
    return false;
  }
  await refreshOcrCatalog();
  return true;
}

/**
 * Downloads a variant of a Hugging Face repo for OCR. The repo is listed for OCR first; only then does the
 * normal download run (the GGUF and its projector), through the drawer. Resolves true when it was queued.
 */
export async function downloadHubVariantForOcr(variant: GGUFVariant): Promise<boolean> {
  const listed = await listHubModelForOcr(variant.repoId);
  if (!listed) return false;
  useDownloadStore.getState().enqueue(variant);
  return true;
}
