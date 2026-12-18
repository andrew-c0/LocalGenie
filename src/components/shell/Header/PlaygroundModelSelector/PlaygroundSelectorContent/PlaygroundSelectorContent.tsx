import { useNavigate } from "react-router-dom";
import { routeById } from "../../../../../navigation/routeUtils";
import type { PlaygroundModelKind } from "../../../../../types";
import { installedGroups, type ToolModels } from "../../../../../utils/playgroundSelector";
import type { PlaygroundCatalogLoads } from "../../../../playground/usePlaygroundCatalogs";
import { RetryBlock } from "../../../../ui/RetryBlock/RetryBlock";
import { SkeletonRows } from "../../../../ui/Skeletons/SkeletonRows";
import { ModelPickerShell } from "../../ModelPicker/ModelPickerShell/ModelPickerShell";
import type { PlaygroundSelectorData } from "../usePlaygroundSelectorData";
import { InstalledModelsView } from "./InstalledModelsView/InstalledModelsView";
import { PlaygroundSelectedPanel } from "./PlaygroundSelectedPanel/PlaygroundSelectedPanel";

/** The Playground models page, from the route table. */
const PLAYGROUND_MODELS_PATH = routeById("models-playground")?.path ?? "/models";

/** A catalog that failed to read, with its message and the call that reads it again. */
interface CatalogFailure {
  catalog: PlaygroundModelKind;
  message: string;
  retry: () => void;
}

/** The distinct catalogs the listed tools read, in tool order. */
function catalogsOf(tools: ToolModels[]): PlaygroundModelKind[] {
  return tools
    .map((tool) => tool.catalog)
    .filter((catalog, index, all) => all.indexOf(catalog) === index);
}

/** The catalogs the listed tools read that failed, with the retry for each. */
function failuresOf(tools: ToolModels[], catalogs: PlaygroundCatalogLoads): CatalogFailure[] {
  return catalogsOf(tools).flatMap((catalog) => {
    const load = catalogs[catalog];
    return load.loadError === null ? [] : [{ catalog, message: load.loadError, retry: load.retry }];
  });
}

interface PlaygroundSelectorContentProps {
  data: PlaygroundSelectorData;
  /** Closes the popover before the Playground models page opens. */
  onPicked: () => void;
}

/**
 * The Playground selector's popover. The left column shows the page's tool and its model, with the tool's "Run on"
 * rows and "Manage models". The right column lists the installed models of the listed tools. A click on a row
 * selects that model for its tool, or clears it when it is already selected; the popover stays open so the change
 * shows. A failed catalog shows its retry above the list, and the models that did load stay listed.
 */
export function PlaygroundSelectorContent({ data, onPicked }: PlaygroundSelectorContentProps) {
  const { tools, currentTool, catalogs, computeRows, compute } = data;
  const navigate = useNavigate();
  const failures = failuresOf(tools, catalogs);
  const isLoading = tools.some(
    (tool) => tool.models === null && catalogs[tool.catalog].loadError === null,
  );
  const isSettled = !isLoading && failures.length === 0;

  /** Closes the popover and opens the Playground models page, on the page's tool when there is one. */
  const openModelsPage = () => {
    onPicked();
    const search = currentTool ? `?tool=${encodeURIComponent(currentTool.group)}` : "";
    navigate(`${PLAYGROUND_MODELS_PATH}${search}`);
  };

  const details = (
    <PlaygroundSelectedPanel
      selected={currentTool?.selected ?? null}
      onToolPage={currentTool !== null}
      computeRows={computeRows}
      compute={compute}
      onManageModels={openModelsPage}
    />
  );

  const list = (
    <>
      {failures.map((failure) => (
        <RetryBlock
          key={failure.catalog}
          compact
          error={failure.message}
          subject="the Playground"
          onRetry={failure.retry}
        />
      ))}
      {isLoading && <SkeletonRows count={3} />}
      <InstalledModelsView
        groups={installedGroups(tools)}
        currentTool={currentTool}
        showToolNames={currentTool === null}
        isSettled={isSettled}
        onGetModels={openModelsPage}
      />
    </>
  );

  return <ModelPickerShell label="Switch Playground model" details={details} list={list} />;
}
