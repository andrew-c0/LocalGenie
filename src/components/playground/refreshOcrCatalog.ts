import { listOcrModels } from "../../services/playground";
import { useOcrStore } from "../../stores/ocrStore";

/**
 * Re-reads the OCR catalog into its store, so a model that was downloaded, listed or deleted shows at once.
 * It runs in the background, so a failure is silent and the catalog keeps its last list.
 */
export async function refreshOcrCatalog(): Promise<void> {
  try {
    useOcrStore.getState().setModels(await listOcrModels());
  } catch {
    // Background refresh: the list on screen stays until the next read.
  }
}
