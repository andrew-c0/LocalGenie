import { listImageModels } from "../../services/playground";
import { usePlaygroundStore } from "../../stores/playgroundStore";

/**
 * Re-reads the image catalog into its store, so a model that was added, downloaded or deleted shows at once.
 * It runs in the background, so a failure is silent and the catalog keeps its last list.
 */
export async function refreshImageCatalog(): Promise<void> {
  try {
    usePlaygroundStore.getState().setModels(await listImageModels());
  } catch {
    // Background refresh: the list on screen stays until the next read.
  }
}
