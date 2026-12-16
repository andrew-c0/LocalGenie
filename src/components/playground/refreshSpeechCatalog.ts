import { listSpeechModels } from "../../services/playground";
import { useSpeechStore } from "../../stores/speechStore";

/**
 * Re-reads the speech catalog into its store, so a model that was added, downloaded or deleted shows at once.
 * It runs in the background, so a failure is silent and the catalog keeps its last list.
 */
export async function refreshSpeechCatalog(): Promise<void> {
  try {
    useSpeechStore.getState().setModels(await listSpeechModels());
  } catch {
    // Background refresh: the list on screen stays until the next read.
  }
}
