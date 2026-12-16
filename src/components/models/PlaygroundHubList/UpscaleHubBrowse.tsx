import { usePlaygroundDownloadBusy } from "../../../hooks/usePlaygroundDownload";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { UPSCALE_HUB_NOTE, UPSCALE_HUB_SORT_OPTIONS } from "../../../utils/upscaleHub";
import { Flex } from "../../ui/Flex/Flex";
import { Secondary } from "../../ui/Typography/Typography";
import { ModelBrowseLoadMore } from "../ModelBrowse/ModelBrowseLoadMore/ModelBrowseLoadMore";
import { ModelBrowseResults } from "../ModelBrowse/ModelBrowseResults/ModelBrowseResults";
import { ModelBrowseToolbar } from "../ModelBrowse/ModelBrowseToolbar/ModelBrowseToolbar";
import { PlaygroundRuntimeNote } from "../PlaygroundRuntimeNote/PlaygroundRuntimeNote";
import { UpscaleHubRow } from "./UpscaleHubRow";
import { useUpscaleHubBrowse } from "./useUpscaleHubBrowse";
import { useUpscaleHubStates } from "./useUpscaleHubStates";

/**
 * The upscaling tool's view of the Playground models page's Hugging Face list: the model files of the repo, with the
 * browse's search, sort and Load more. The list is read once; Try again reads it again.
 */
export function UpscaleHubBrowse() {
  const browse = useUpscaleHubBrowse();
  const stateOf = useUpscaleHubStates();
  const isAnyDownloading = usePlaygroundDownloadBusy();

  return (
    <Flex direction="column" gap="m">
      <PlaygroundRuntimeNote group="upscale" />
      <Secondary>{UPSCALE_HUB_NOTE}</Secondary>
      <ModelBrowseToolbar
        search={{
          value: browse.query,
          placeholder: "Search upscaling models…",
          label: "Search upscaling models",
          onChange: browse.setQuery,
        }}
        sort={{
          value: browse.sort,
          options: UPSCALE_HUB_SORT_OPTIONS,
          onChange: browse.setSort,
        }}
      />
      <ModelBrowseResults
        items={browse.shown}
        rowKey={(model) => model.fileName}
        renderRow={(model) => (
          <UpscaleHubRow model={model} state={stateOf(model)} isAnyDownloading={isAnyDownloading} />
        )}
        isLoading={browse.isLoading}
        error={browse.error}
        subject={SERVICE_NAMES.huggingFace}
        onRetry={browse.retry}
        emptyMessage={
          browse.query.trim()
            ? "No upscaling models match the search."
            : "No upscaling models are listed on Hugging Face."
        }
      />
      <ModelBrowseLoadMore
        hasMore={browse.hasMore}
        isBusy={false}
        error={null}
        subject={SERVICE_NAMES.huggingFace}
        onLoadMore={browse.loadMore}
        onRetry={browse.retry}
      />
    </Flex>
  );
}
