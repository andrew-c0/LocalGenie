import { Button, Switch } from "@fluentui/react-components";
import {
  ArrowSortRegular,
  ChevronDownRegular,
  ChevronRightRegular,
  OpenRegular,
} from "@fluentui/react-icons";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import type { HubModel, HubSort } from "../../../services/hubApi";
import { activeFacetCount, type HubBrowseStore } from "../../../stores/hubBrowseStore";
import { baseModelOf } from "../../../utils/hubModelInfo";
import type { ModelListRowData } from "../../../utils/modelListRow";
import { Flex } from "../../ui/Flex/Flex";
import { ModelListRow } from "../../ui/ModelListRow/ModelListRow";
import { ModelBrowseLoadMore } from "../ModelBrowse/ModelBrowseLoadMore/ModelBrowseLoadMore";
import { ModelBrowseResults } from "../ModelBrowse/ModelBrowseResults/ModelBrowseResults";
import { ModelBrowseToolbar } from "../ModelBrowse/ModelBrowseToolbar/ModelBrowseToolbar";
import { openHubModelPage } from "../openHubModelPage";
import { HubFacetPanel } from "./HubFacetPanel/HubFacetPanel";
import { useHubModelRows } from "./useHubModelRows";
import "./HubModelBrowser.css";

const SORT_OPTIONS: { value: HubSort; label: string }[] = [
  { value: "downloads", label: "Most downloads" },
  { value: "likes", label: "Most likes" },
  { value: "lastModified", label: "Recently updated" },
  { value: "trendingScore", label: "Trending" },
  { value: "createdAt", label: "Newest" },
];

interface Props {
  /** The browse state this list reads. Each page has its own instance, so its search and cache stay apart. */
  useBrowse: HubBrowseStore;
  /** The address of a repo's detail page, from its id. */
  detailPathOf: (repoId: string) => string;
  /** Adds the page's own state to a row, such as the OCR page greying a repo it cannot run. */
  decorateRow?: (model: HubModel, row: ModelListRowData) => ModelListRowData;
  /** Keeps only the models the page lists, such as the repos another list already shows. */
  isShown?: (model: HubModel) => boolean;
  /** Shows the search box. Off when the page's own search box drives this list. */
  showSearch?: boolean;
  /** A search to run when the page opens, from the Installed page's "Search Hugging Face" row. */
  initialSearch: string | null;
}

/** The browse fields this list reads. Picked as a shallow copy, so a change to fields the list does not show leaves it alone. */
function selectBrowseView(s: ReturnType<HubBrowseStore["getState"]>) {
  return {
    search: s.search,
    sort: s.sort,
    ascending: s.ascending,
    facets: s.facets,
    ggufOnly: s.ggufOnly,
    setGgufOnly: s.setGgufOnly,
    models: s.models,
    nextCursor: s.nextCursor,
    isLoading: s.isLoading,
    isFetchingMore: s.isFetchingMore,
    error: s.error,
    loadMoreError: s.loadMoreError,
    setSearch: s.setSearch,
    setSort: s.setSort,
    toggleAscending: s.toggleAscending,
    refresh: s.refresh,
    fetchMore: s.fetchMore,
  };
}

/** Hugging Face browse: a search, sorting, facet filters and cursor pagination, as a column of model rows. */
export default function HubModelBrowser({
  useBrowse,
  detailPathOf,
  decorateRow,
  isShown,
  showSearch = true,
  initialSearch,
}: Props) {
  const s = useBrowse(useShallow(selectBrowseView));
  const navigate = useNavigate();
  const { models, isLoading, error, refresh } = s;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const rowData = useHubModelRows();

  // A search handed over from another page runs once, with its text in the search box.
  useEffect(() => {
    if (!initialSearch) return;
    const browse = useBrowse.getState();
    browse.setSearch(initialSearch);
    void browse.refresh();
  }, [initialSearch, useBrowse]);

  useEffect(() => {
    if (!initialSearch && models.length === 0 && !isLoading && !error) void refresh();
  }, [initialSearch, models.length, isLoading, error, refresh]);

  /** A model's row: the shared Hub row, with the page's own decoration. */
  const rowOf = (model: HubModel) => {
    const row = rowData(model);
    return decorateRow ? decorateRow(model, row) : row;
  };

  const activeFilterCount = activeFacetCount(s.facets);
  // The page's list filter and "Base models only" are applied to the loaded page: the Hub has no filter for them.
  const listed = isShown ? s.models.filter(isShown) : s.models;
  const shown = s.facets.baseOnly ? listed.filter((m) => baseModelOf(m.tags) === null) : listed;

  return (
    <div className="hub-model-browser__root">
      <ModelBrowseToolbar
        search={
          showSearch
            ? {
                value: s.search,
                placeholder: "Search all Hugging Face models…",
                label: "Search Hugging Face models",
                onChange: s.setSearch,
                onSearch: () => void s.refresh(),
                busy: s.isLoading,
              }
            : undefined
        }
        sort={{ value: s.sort, options: SORT_OPTIONS, onChange: s.setSort }}
      >
        <Button
          appearance="secondary"
          icon={filtersOpen ? <ChevronDownRegular /> : <ChevronRightRegular />}
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
        >
          Filters{activeFilterCount > 0 ? ` (${activeFilterCount} active)` : ""}
        </Button>
      </ModelBrowseToolbar>

      {filtersOpen && (
        <div className="hub-model-browser__filters">
          <Flex gap="m" align="center" wrap>
            <Button
              appearance="secondary"
              icon={<ArrowSortRegular />}
              onClick={s.toggleAscending}
              title={s.ascending ? "Ascending" : "Descending"}
            >
              {s.ascending ? "Asc" : "Desc"}
            </Button>
            <Switch
              label="GGUF only"
              checked={s.ggufOnly}
              onChange={(_, data) => s.setGgufOnly(data.checked)}
              title="Show only models with GGUF weights (runnable by GenieX)"
            />
          </Flex>
          <HubFacetPanel useBrowse={useBrowse} />
        </div>
      )}

      <ModelBrowseResults
        items={shown}
        rowKey={(m) => m._id}
        renderRow={(m) => (
          <ModelListRow
            model={rowOf(m)}
            onOpen={() => navigate(detailPathOf(m.id))}
            menu={[
              {
                label: "Open on Hugging Face",
                icon: <OpenRegular />,
                onClick: () => openHubModelPage(m.id),
              },
            ]}
          />
        )}
        isLoading={s.isLoading}
        error={s.error}
        subject="Hugging Face"
        onRetry={() => void s.refresh()}
        emptyMessage="No models match the current filters."
        isFetchingMore={s.isFetchingMore}
      />

      <ModelBrowseLoadMore
        hasMore={Boolean(s.nextCursor) && !s.isLoading}
        isBusy={s.isFetchingMore}
        error={s.loadMoreError}
        subject="Hugging Face"
        onLoadMore={() => void s.fetchMore()}
        onRetry={() => void s.fetchMore()}
      />
    </div>
  );
}
