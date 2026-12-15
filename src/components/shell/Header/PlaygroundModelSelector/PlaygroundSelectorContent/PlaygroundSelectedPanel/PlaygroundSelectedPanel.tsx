import { Button } from "@fluentui/react-components";
import type { ComputeRowView } from "../../../../../../utils/playgroundCompute";
import type { SelectorModel } from "../../../../../../utils/playgroundSelector";
import type { ComputeControls } from "../../../../../playground/ImageGeneration/useComputeDevices";
import { Meta } from "../../../../../ui/Typography/Typography";
import { ModelSummary } from "../../../ModelPicker/ModelSummary/ModelSummary";
import { ComputeRunOnRow } from "../ComputeRunOnRow/ComputeRunOnRow";

interface PlaygroundSelectedPanelProps {
  /** The page's tool uses this model. Null when none is chosen. */
  selected: SelectorModel | null;
  /** The popover is for one tool's page, not the landing that lists every tool. */
  onToolPage: boolean;
  /** The page's "Run on" rows. Empty on the landing. */
  computeRows: ComputeRowView[];
  compute: ComputeControls;
  onManageModels: () => void;
}

/**
 * The left column of the Playground selector: the tool's model, or a prompt when none is chosen, then the tool's
 * "Run on" rows and "Manage models". The Playground models have no capability icons and no RAM figure here.
 */
export function PlaygroundSelectedPanel({
  selected,
  onToolPage,
  computeRows,
  compute,
  onManageModels,
}: PlaygroundSelectedPanelProps) {
  const prompt = onToolPage
    ? "No model selected. Pick one from the list."
    : "Pick a model from the list. Each tool keeps its own.";

  return (
    <>
      {selected ? (
        <ModelSummary name={selected.name} lines={[selected.detail]} />
      ) : (
        <Meta>{prompt}</Meta>
      )}

      {computeRows.map((row) => (
        <ComputeRunOnRow
          key={row.label}
          row={row}
          error={row.setting === "device" ? compute.error : null}
          refresh={row.setting === "device" ? compute : undefined}
        />
      ))}

      <Button appearance="subtle" onClick={onManageModels}>
        Manage models
      </Button>
    </>
  );
}
