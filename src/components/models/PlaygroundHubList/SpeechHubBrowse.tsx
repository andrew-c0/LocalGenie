import { usePlaygroundDownloadBusy } from "../../../hooks/usePlaygroundDownload";
import { SERVICE_NAMES } from "../../../utils/networkError";
import {
  SPEECH_HUB_SORT_OPTIONS,
  type SpeechHubTool,
  speechHubToolInfoOf,
} from "../../../utils/speechHub";
import { Flex } from "../../ui/Flex/Flex";
import { Secondary } from "../../ui/Typography/Typography";
import { ModelBrowseLoadMore } from "../ModelBrowse/ModelBrowseLoadMore/ModelBrowseLoadMore";
import { ModelBrowseResults } from "../ModelBrowse/ModelBrowseResults/ModelBrowseResults";
import { ModelBrowseToolbar } from "../ModelBrowse/ModelBrowseToolbar/ModelBrowseToolbar";
import { PlaygroundRuntimeNote } from "../PlaygroundRuntimeNote/PlaygroundRuntimeNote";
import { SpeechHubRow } from "./SpeechHubRow";
import { useSpeechHubBrowse } from "./useSpeechHubBrowse";
import { useSpeechHubStates } from "./useSpeechHubStates";

/**
 * One speech tool's view of the Playground models page's Hugging Face list: the sherpa-onnx models of its GitHub
 * release, with the browse's search, sort and Load more. Each tool has its own list. The list is read once; Try again
 * reads it again.
 */
export function SpeechHubBrowse({ tool }: { tool: SpeechHubTool }) {
  const browse = useSpeechHubBrowse(tool);
  const stateOf = useSpeechHubStates();
  const isAnyDownloading = usePlaygroundDownloadBusy();

  return (
    <Flex direction="column" gap="m">
      <PlaygroundRuntimeNote group={tool} />
      <Secondary>{speechHubToolInfoOf(tool).note}</Secondary>
      <ModelBrowseToolbar
        search={{
          value: browse.query,
          placeholder: "Search speech models…",
          label: "Search speech models",
          onChange: browse.setQuery,
        }}
        sort={{ value: browse.sort, options: SPEECH_HUB_SORT_OPTIONS, onChange: browse.setSort }}
      />
      <ModelBrowseResults
        items={browse.shown}
        rowKey={(release) => release.assetName}
        renderRow={(release) => (
          <SpeechHubRow
            tool={tool}
            release={release}
            state={stateOf(release)}
            isAnyDownloading={isAnyDownloading}
          />
        )}
        isLoading={browse.isLoading}
        error={browse.error}
        subject={SERVICE_NAMES.github}
        onRetry={browse.retry}
        emptyMessage={
          browse.query.trim()
            ? "No speech models match the search."
            : "No speech models are listed on GitHub."
        }
      />
      <ModelBrowseLoadMore
        hasMore={browse.hasMore}
        isBusy={false}
        error={null}
        subject={SERVICE_NAMES.github}
        onLoadMore={browse.loadMore}
        onRetry={browse.retry}
      />
    </Flex>
  );
}
