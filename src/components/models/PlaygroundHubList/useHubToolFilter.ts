import {
  useImageToImageHubBrowseStore,
  useTextToImageHubBrowseStore,
} from "../../../stores/imageHubBrowseStore";
import { useOcrHubBrowseStore } from "../../../stores/ocrHubBrowseStore";
import { hubToolOf } from "../../../utils/playgroundHub";
import type { ToolFilter } from "../../../utils/playgroundModelsCatalog";

/**
 * The tool the Hugging Face view shows. A tool named in the URL is kept; without one, the first hub tool with results
 * is shown (see `hubToolOf`). Derived from the browse states, so the URL is not rewritten.
 */
export function useHubToolFilter(requested: ToolFilter): ToolFilter {
  const textToImageCount = useTextToImageHubBrowseStore((s) => s.models.length);
  const imageToImageCount = useImageToImageHubBrowseStore((s) => s.models.length);
  const ocrCount = useOcrHubBrowseStore((s) => s.models.length);
  return hubToolOf(requested, {
    imageGeneration: textToImageCount,
    imageToImage: imageToImageCount,
    ocr: ocrCount,
  });
}
