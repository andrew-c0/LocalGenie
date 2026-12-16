import { useOcrHubBrowseStore } from "../../../stores/ocrHubBrowseStore";
import { ocrHubPathOf, ocrHubRowData } from "../../../utils/ocrHub";
import type { ToolFilter } from "../../../utils/playgroundModelsCatalog";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { HubToolBrowse } from "./HubToolBrowse";
import { ImageHubBrowse } from "./ImageHubBrowse";

/**
 * The Hugging Face view of the Playground models page for one tool. OCR and the two image tools list their Hugging
 * Face repos with the Hugging Face tab's browser, each on its own browse state; the other tools have none yet.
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
  return <StateBlock message="Hugging Face models for this tool are not available yet." />;
}
