import type { HubModel } from "../../../services/hubApi";
import type { HubBrowseStore } from "../../../stores/hubBrowseStore";
import type { ModelListRowData } from "../../../utils/modelListRow";
import type { HubTool } from "../../../utils/playgroundHub";
import { Flex } from "../../ui/Flex/Flex";
import HubModelBrowser from "../HubModelBrowser/HubModelBrowser";
import { PlaygroundRuntimeNote } from "../PlaygroundRuntimeNote/PlaygroundRuntimeNote";

interface HubToolBrowseProps {
  tool: HubTool;
  /** The tool's own browse state, so its search and cache stay apart from the other tools. */
  useBrowse: HubBrowseStore;
  detailPathOf: (repo: string) => string;
  decorateRow: (model: HubModel, row: ModelListRowData) => ModelListRowData;
}

/** One tool's Hugging Face list: the note when its runtime is missing, then the Hugging Face tab's browser. */
export function HubToolBrowse({ tool, useBrowse, detailPathOf, decorateRow }: HubToolBrowseProps) {
  return (
    <Flex direction="column" gap="m">
      <PlaygroundRuntimeNote group={tool} />
      <HubModelBrowser
        useBrowse={useBrowse}
        detailPathOf={detailPathOf}
        decorateRow={decorateRow}
        showSearch
        initialSearch={null}
      />
    </Flex>
  );
}
