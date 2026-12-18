import { SearchBox } from "@fluentui/react-components";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PlaygroundHubList } from "../../components/models/PlaygroundHubList/PlaygroundHubList";
import { useHubToolFilter } from "../../components/models/PlaygroundHubList/useHubToolFilter";
import { PlaygroundCatalogSection } from "../../components/models/PlaygroundModelsCatalog/PlaygroundCatalogSection";
import { usePlaygroundModelsCatalog } from "../../components/models/PlaygroundModelsCatalog/usePlaygroundModelsCatalog";
import { ChipRow } from "../../components/ui/ChipRow/ChipRow";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../components/ui/Flex/Flex";
import { PageHeader } from "../../components/ui/PageHeader/PageHeader";
import { RetryBlock } from "../../components/ui/RetryBlock/RetryBlock";
import {
  SegmentedControl,
  type SegmentedOption,
} from "../../components/ui/SegmentedControl/SegmentedControl";
import { SkeletonRows } from "../../components/ui/Skeletons/SkeletonRows";
import { StateBlock } from "../../components/ui/StateBlock/StateBlock";
import { routeById } from "../../navigation/routeUtils";
import { deleteBodyOf } from "../../utils/playgroundLocalModels";
import {
  catalogSectionsOf,
  filterCatalogRows,
  HUB_VIEW_TOOL_OPTIONS,
  INSTALLED_FILTER_OPTIONS,
  type InstalledFilter,
  TOOL_FILTER_OPTIONS,
  type ToolFilter,
  toolFilterOf,
} from "../../utils/playgroundModelsCatalog";
import {
  hubSourceLabelOf,
  type PlaygroundModelsSource,
  playgroundModelsSourceOf,
  playgroundSubtitleOf,
  playgroundViewParams,
} from "../../utils/playgroundModelsView";
import { deleteModelTitle } from "../../utils/playgroundText";
import "./PlaygroundModelsPage.css";

/** The two views. The second is named for where its models come from on the shown tab. */
function sourceOptionsOf(tool: ToolFilter): SegmentedOption<PlaygroundModelsSource>[] {
  return [
    { value: "recommended", label: "Recommended" },
    { value: "huggingface", label: hubSourceLabelOf(tool) },
  ];
}

/**
 * Playground models (`/models/playground`), in two views kept in the URL. Recommended (the default): the curated
 * models with their installed state, grouped by tool, with download and delete; the name box filters them.
 * Hugging Face (`?source=huggingface`): the Hugging Face models of the tool, with the Hugging Face tab's search.
 * `?tool=<group>` picks the tool in either view, and both keep each other when changed.
 */
export default function PlaygroundModelsPage() {
  const route = routeById("models-playground");
  const [params, setParams] = useSearchParams();
  const source = playgroundModelsSourceOf(params.get("source"));
  const tool = toolFilterOf(params.get("tool"));
  const [installed, setInstalled] = useState<InstalledFilter>("all");
  const [query, setQuery] = useState("");
  const catalog = usePlaygroundModelsCatalog();
  const isHub = source === "huggingface";
  // The Hugging Face view has no "All tools": without a tool in the URL, it shows the first hub tool with results.
  const hubTool = useHubToolFilter(tool);
  const shownTool = isHub ? hubTool : tool;
  const sourceOptions = sourceOptionsOf(shownTool);

  const sections = useMemo(
    () => catalogSectionsOf(filterCatalogRows(catalog.rows, { tool, installed, query })),
    [catalog.rows, tool, installed, query],
  );
  const isFiltered = tool !== "all" || installed !== "all" || query.trim() !== "";
  /** The empty note waits until every catalog has loaded and none failed, so it never sits by an error. */
  const isSettled = !catalog.isLoading && catalog.failures.length === 0;

  const chooseTool = (value: ToolFilter) =>
    setParams(playgroundViewParams(params, { tool: value }), { replace: true });
  const chooseSource = (value: PlaygroundModelsSource) =>
    setParams(playgroundViewParams(params, { source: value }), { replace: true });

  return (
    <div className="playground-models-page__page">
      <div className="playground-models-page__inner">
        <PageHeader
          title={route?.title}
          subtitle={playgroundSubtitleOf(shownTool, route?.description ?? "")}
          actions={
            <SegmentedControl
              aria-label="Show the models from"
              options={sourceOptions}
              value={source}
              onChange={chooseSource}
            />
          }
        />

        <Flex direction="column" gap="s">
          <ChipRow
            options={isHub ? HUB_VIEW_TOOL_OPTIONS : TOOL_FILTER_OPTIONS}
            value={shownTool}
            onChange={chooseTool}
            ariaLabel="Playground tool"
          />
          {!isHub && (
            <>
              <ChipRow
                options={INSTALLED_FILTER_OPTIONS}
                value={installed}
                onChange={setInstalled}
                ariaLabel="Installed state"
              />
              <div className="playground-models-page__toolbar">
                <SearchBox
                  className="playground-models-page__search"
                  placeholder="Filter by model name"
                  aria-label="Filter Playground models by name"
                  value={query}
                  onChange={(_, data) => setQuery(data.value)}
                />
              </div>
            </>
          )}
        </Flex>

        {isHub ? (
          <PlaygroundHubList tool={shownTool} />
        ) : (
          <>
            {catalog.failures.map((failure) => (
              <RetryBlock
                key={failure.kind}
                compact
                error={failure.message}
                subject="the Playground"
                onRetry={failure.retry}
              />
            ))}

            {catalog.isLoading && <SkeletonRows count={4} variant="row" />}

            {sections.map((section) => (
              <PlaygroundCatalogSection
                key={section.group}
                section={section}
                isAnyDownloading={catalog.isAnyDownloading}
                deletingModelId={catalog.deletingModelId}
                onDelete={catalog.requestDelete}
              />
            ))}

            {isSettled && sections.length === 0 && (
              <StateBlock
                icon="🔍"
                message={
                  isFiltered
                    ? "No Playground models match these filters."
                    : "No Playground models are listed."
                }
              />
            )}
          </>
        )}

        {catalog.pendingModel && (
          <ConfirmDialog
            title={deleteModelTitle(catalog.pendingModel.label)}
            message={deleteBodyOf(catalog.pendingModel)}
            confirmLabel="Delete"
            onConfirm={catalog.confirmDelete}
            onCancel={catalog.cancelDelete}
          />
        )}
      </div>
    </div>
  );
}
