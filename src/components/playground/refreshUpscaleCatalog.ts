import { listUpscaleModels } from "../../services/playground";
import { usePlaygroundStore } from "../../stores/playgroundStore";

/**
 * Re-reads the upscaling catalog into its store, so a model that was added or downloaded shows at once. It runs in the
 * background, so a failure is silent and the catalog keeps its last list.
 */
export async function refreshUpscaleCatalog(): Promise<void> {
  try {
    usePlaygroundStore.getState().setUpscaleModels(await listUpscaleModels());
  } catch {
    // Background refresh: the list on screen stays until the next read.
  }
}
