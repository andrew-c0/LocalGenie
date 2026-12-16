import {
  useImageToImageHubBrowseStore,
  useTextToImageHubBrowseStore,
} from "../../../stores/imageHubBrowseStore";
import { useOcrHubBrowseStore } from "../../../stores/ocrHubBrowseStore";
import { useSpeechHubStore } from "../../../stores/speechHubStore";
import { useUpscaleHubStore } from "../../../stores/upscaleHubStore";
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
  const sttCount = useSpeechHubStore((s) => s.lists.stt.releases?.length ?? 0);
  const ttsCount = useSpeechHubStore((s) => s.lists.tts.releases?.length ?? 0);
  const audioCount = useSpeechHubStore((s) => s.lists.audio.releases?.length ?? 0);
  const upscaleCount = useUpscaleHubStore((s) => s.items?.length ?? 0);
  return hubToolOf(requested, {
    imageGeneration: textToImageCount,
    imageToImage: imageToImageCount,
    ocr: ocrCount,
    stt: sttCount,
    tts: ttsCount,
    audioToAudio: audioCount,
    upscale: upscaleCount,
  });
}
