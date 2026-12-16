import { useOcrHubBrowseStore } from "../../../stores/ocrHubBrowseStore";
import { ocrHubPathOf, ocrHubRowData } from "../../../utils/ocrHub";
import { hasHubModelsFor, type ToolFilter } from "../../../utils/playgroundModelsCatalog";
import { Flex } from "../../ui/Flex/Flex";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import HubModelBrowser from "../HubModelBrowser/HubModelBrowser";
import { PlaygroundRuntimeNote } from "../PlaygroundRuntimeNote/PlaygroundRuntimeNote";

/**
 * The Hugging Face view of the Playground models page for one tool. OCR (and All tools) list the Hugging Face
 * OCR models with the Hugging Face tab's browser, on its own browse state; the other tools have none yet.
 */
export function PlaygroundHubList({ tool }: { tool: ToolFilter }) {
  if (!hasHubModelsFor(tool)) {
    return <StateBlock message="Hugging Face models for this tool are not available yet." />;
  }

  return (
    <Flex direction="column" gap="m">
      {tool === "ocr" && <PlaygroundRuntimeNote group="ocr" />}
      <HubModelBrowser
        useBrowse={useOcrHubBrowseStore}
        detailPathOf={ocrHubPathOf}
        decorateRow={ocrHubRowData}
        showSearch
        initialSearch={null}
      />
    </Flex>
  );
}
