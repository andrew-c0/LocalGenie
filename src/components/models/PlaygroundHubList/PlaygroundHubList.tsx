import { useOcrHubBrowseStore } from "../../../stores/ocrHubBrowseStore";
import { ocrHubPathOf, ocrHubRowData } from "../../../utils/ocrHub";
import type { ToolFilter } from "../../../utils/playgroundModelsCatalog";
import { isSpeechHubTool } from "../../../utils/speechHub";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { HubToolBrowse } from "./HubToolBrowse";
import { ImageHubBrowse } from "./ImageHubBrowse";
import { SpeechHubBrowse } from "./SpeechHubBrowse";
import { UpscaleHubBrowse } from "./UpscaleHubBrowse";

/**
 * The Hugging Face view of the Playground models page for one tool. OCR and the two image tools list their Hugging
 * Face repos with the Hugging Face tab's browser, each on its own browse state; the speech tools list the sherpa-onnx
 * releases; the other tools have none yet.
 */
export function PlaygroundHubList({ tool }: { tool: ToolFilter }) {
  if (tool === "ocr") {
    return (
      <HubToolBrowse
        tool="ocr"
        useBrowse={useOcrHubBrowseStore}
        detailPathOf={ocrHubPathOf}
        decorateRow={ocrHubRowData}
      />
    );
  }
  if (tool === "imageGeneration" || tool === "imageToImage") {
    return <ImageHubBrowse tool={tool} />;
  }
  if (tool === "upscale") return <UpscaleHubBrowse />;
  // Keyed by tool: each speech list keeps its own search and sort, and a switch starts the other one fresh.
  if (isSpeechHubTool(tool)) return <SpeechHubBrowse key={tool} tool={tool} />;
  return <StateBlock message="Hugging Face models for this tool are not available yet." />;
}
