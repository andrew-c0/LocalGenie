import { Button, SearchBox, Spinner, Switch } from "@fluentui/react-components";
import {
  ArrowSortRegular,
  ChevronDownRegular,
  ChevronRightRegular,
  OpenRegular,
} from "@fluentui/react-icons";
import { type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { HubModel, HubSort } from "../../../services/hubApi";
import { activeFacetCount, type HubBrowseStore } from "../../../stores/hubBrowseStore";
import { baseModelOf } from "../../../utils/hubModelInfo";
import type { ModelListRowData } from "../../../utils/modelListRow";
import { Flex } from "../../ui/Flex/Flex";
import { ModelListRow } from "../../ui/ModelListRow/ModelListRow";
import { OptionDropdown } from "../../ui/OptionDropdown/OptionDropdown";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonRows } from "../../ui/Skeletons/SkeletonRows";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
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

/** Hugging Face browse: a search, sorting, facet filters and cursor pagination, as a column of model rows. */
export default function HubModelBrowser({
  useBrowse,
  detailPathOf,
  decorateRow,
  isShown,
  showSearch = true,
  initialSearch,
}: Props) {
  const s = useBrowse();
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

  /** The list area: a skeleton while loading, the retry for a failed first load, a text, or the rows. */
  const resultsView = (): ReactNode => {
    if (s.isLoading) return <SkeletonRows count={8} variant="row" />;
    // A failed first load shows only the retry, not the "no models" text.
    if (s.error && shown.length === 0) {
      return <RetryBlock error={s.error} subject="Hugging Face" onRetry={() => void s.refresh()} />;
    }
    if (shown.length === 0) {
      return <StateBlock icon="🔍" message="No models match the current filters." />;
    }
    return (
      <Flex direction="column" gap="s">
        {s.error && (
          <RetryBlock
            compact
            error={s.error}
            subject="Hugging Face"
            onRetry={() => void s.refresh()}
          />
        )}
        {shown.map((m) => (
          <ModelListRow
            key={m._id}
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
        ))}
        {s.isFetchingMore && <SkeletonRows count={3} variant="row" />}
      </Flex>
    );
  };

  return (
    <div className="hub-model-browser__root">
      <div className="hub-model-browser__toolbar">
        {showSearch && (
          <>
            <SearchBox
              className="hub-model-browser__search"
              placeholder="Search all Hugging Face models…"
              aria-label="Search Hugging Face models"
              value={s.search}
              onChange={(_, data) => s.setSearch(data.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void s.refresh();
              }}
            />
            <Button appearance="primary" onClick={() => void s.refresh()}>
              {s.isLoading ? <Spinner size="tiny" /> : "Search"}
            </Button>
          </>
        )}
        <div className="hub-model-browser__sort">
          <OptionDropdown
            ariaLabel="Sort models"
            options={SORT_OPTIONS}
            value={s.sort}
            onChange={s.setSort}
          />
        </div>
        <Button
          appearance="secondary"
          icon={filtersOpen ? <ChevronDownRegular /> : <ChevronRightRegular />}
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
        >
          Filters{activeFilterCount > 0 ? ` (${activeFilterCount} active)` : ""}
        </Button>
      </div>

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

      {resultsView()}

      {s.nextCursor && !s.isLoading && (
        <div className="hub-model-browser__center">
          {s.loadMoreError ? (
            <RetryBlock
              compact
              error={s.loadMoreError}
              subject="Hugging Face"
              onRetry={() => void s.fetchMore()}
            />
          ) : (
            <Button
              appearance="secondary"
              disabled={s.isFetchingMore}
              onClick={() => void s.fetchMore()}
            >
              {s.isFetchingMore ? <Spinner size="tiny" /> : "Load more"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
