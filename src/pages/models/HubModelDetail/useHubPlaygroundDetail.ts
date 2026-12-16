import type {
  HubDetailInput,
  HubPlaygroundDetail,
  HubPlaygroundTarget,
} from "./hubPlaygroundDetail";
import { useImageHubDetail } from "./useImageHubDetail";
import { useOcrHubDetail } from "./useOcrHubDetail";

/**
 * The Playground context of a Hugging Face repo's detail page: OCR or one image tool, or null on the Models page.
 * Both contexts are read on every render, since the hooks cannot be called conditionally; only the target's is returned.
 */
export function useHubPlaygroundDetail(
  repoId: string,
  target: HubPlaygroundTarget | null,
  input: HubDetailInput,
): HubPlaygroundDetail | null {
  const ocr = useOcrHubDetail(repoId, input);
  const image = useImageHubDetail(
    repoId,
    target?.kind === "image" ? target.group : "imageGeneration",
    input,
  );
  if (target === null) return null;
  return target.kind === "ocr" ? ocr : image;
}
