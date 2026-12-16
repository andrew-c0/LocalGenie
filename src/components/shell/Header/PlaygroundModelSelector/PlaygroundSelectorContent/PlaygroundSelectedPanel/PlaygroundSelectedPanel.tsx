import { Button } from "@fluentui/react-components";
import { ArrowClockwiseRegular } from "@fluentui/react-icons";
import type { ComputeRowView } from "../../../../../../utils/playgroundCompute";
import type { SelectorModel } from "../../../../../../utils/playgroundSelector";
import type { ComputeControls } from "../../../../../playground/ImageGeneration/useComputeDevices";
import { chooseRunOn } from "../../../../../playground/playgroundSelection";
import { Flex } from "../../../../../ui/Flex/Flex";
import { IconButton } from "../../../../../ui/IconButton/IconButton";
import { Meta } from "../../../../../ui/Typography/Typography";
import { ModelSummary } from "../../../ModelPicker/ModelSummary/ModelSummary";
import { RunOnRow } from "../../../ModelPicker/RunOnRow/RunOnRow";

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
 * The left column of the Playground selector, laid out like the chat selector's: the tool's model, or a prompt
 * when none is chosen; the tool's "Run on" rows; then "Manage models". The Playground models have no capability
 * icons and no RAM figure here. The landing names no tool, so its prompt says where to pick.
 */
export function PlaygroundSelectedPanel({
  selected,
  onToolPage,
  computeRows,
  compute,
  onManageModels,
}: PlaygroundSelectedPanelProps) {
  const refreshButton = (
    <IconButton
      appearance="secondary"
      icon={<ArrowClockwiseRegular />}
      label="Refresh compute devices"
      disabled={!compute.canRefresh}
      onClick={compute.refresh}
    />
  );

  return (
    <>
      {selected ? (
        <ModelSummary name={selected.name} lines={[selected.detail]} />
      ) : (
        <Meta>
          {onToolPage
            ? "No model selected."
            : "Pick a model from the list. Each tool keeps its own."}
        </Meta>
      )}

      {computeRows.map((row) => {
        const isDeviceRow = row.setting === "device";
        return (
          <RunOnRow
            key={row.label}
            label={row.label}
            help={row.help}
            options={row.options.map((option) => ({
              value: option.value,
              label: option.label,
              disabled: !option.enabled,
            }))}
            value={row.value}
            onChange={(next) => {
              if (row.setting !== null) chooseRunOn(row.setting, next);
            }}
            hint={(isDeviceRow ? compute.error : null) ?? row.hint}
            action={isDeviceRow ? refreshButton : undefined}
          />
        );
      })}

      <Flex direction="column" gap="s" align="stretch">
        <Button appearance="subtle" onClick={onManageModels}>
          Manage models
        </Button>
      </Flex>
    </>
  );
}
