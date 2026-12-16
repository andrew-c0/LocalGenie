import { imageHubBrowseOptions } from "../utils/imageHub";
import { createHubBrowseStore } from "./hubBrowseStore";

/**
 * The Playground models page's Hugging Face browse for text to image. Its own instance: the Hugging Face tab's state
 * and the other Playground tools' states are not shared.
 */
export const useTextToImageHubBrowseStore = createHubBrowseStore(
  imageHubBrowseOptions("imageGeneration"),
);

/** The Playground models page's Hugging Face browse for image to image. Its own instance, as the text to image one. */
export const useImageToImageHubBrowseStore = createHubBrowseStore(
  imageHubBrowseOptions("imageToImage"),
);
