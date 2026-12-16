import { listUpscaleHubModels } from "../services/playground";
import { UPSCALE_HUB_LOAD_ERROR } from "../utils/upscaleText";
import { createHubListStore } from "./hubListStore";

/**
 * The upscaling models of the Playground's Hugging Face view: the files of the repo, read once and kept across page
 * visits. A failed refresh keeps the list on screen, and its error is shown beside it.
 */
export const useUpscaleHubStore = createHubListStore(listUpscaleHubModels, UPSCALE_HUB_LOAD_ERROR);
