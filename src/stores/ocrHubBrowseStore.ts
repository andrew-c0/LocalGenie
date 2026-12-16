import { OCR_HUB_BROWSE_OPTIONS } from "../utils/ocrHub";
import { createHubBrowseStore } from "./hubBrowseStore";

/** The Playground models page's Hugging Face browse for OCR models. Its own instance: the Hugging Face tab's state is not shared. */
export const useOcrHubBrowseStore = createHubBrowseStore(OCR_HUB_BROWSE_OPTIONS);
