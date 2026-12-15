import { Button, Spinner } from "@fluentui/react-components";
import { useModelCapabilityBadges } from "../../../../../hooks/useModelCapabilityBadges";
import { COMPUTE_TARGETS, type ComputeChoice } from "../../../../../stores/modelStore";
import type { ModelInfo } from "../../../../../types";
import { shortName } from "../../../../../utils/format";
import {
  COMPUTE_CHOICE_META,
  type PickerAction,
  type PickerActionId,
} from "../../../../../utils/modelPicker";
import type { SelectedRam } from "../../../../../utils/modelRam";
import { Flex } from "../../../../ui/Flex/Flex";
import {
  SegmentedControl,
  type SegmentedOption,
} from "../../../../ui/SegmentedControl/SegmentedControl";
import { Body, Meta } from "../../../../ui/Typography/Typography";
import { ModelRamBlock } from "../../ModelPicker/ModelRamBlock/ModelRamBlock";
import { ModelSummary } from "../../ModelPicker/ModelSummary/ModelSummary";

const COMPUTE_OPTIONS: SegmentedOption<ComputeChoice>[] = COMPUTE_TARGETS.map((target) => ({
  value: target,
  label: COMPUTE_CHOICE_META[target].label,
  title: COMPUTE_CHOICE_META[target].hint,
}));

/** The facts lines of the selected model: its quant and size, then where it is loaded. */
function factLinesOf(
  model: ModelInfo,
  loaded: boolean,
  loadedCompute: ComputeChoice | null,
): string[] {
  const quant = model.precisions[0];
  const sizeLine = quant ? `${quant} · ${model.size}` : model.size;
  const loadedLine =
    loaded && loadedCompute ? `Loaded on ${COMPUTE_CHOICE_META[loadedCompute].label}` : "";
  return [sizeLine, loadedLine];
}

interface SelectedModelPanelProps {
  /** The selected model, or null when there is none. */
  model: ModelInfo | null;
  /** The selected model is loaded on the server. */
  loaded: boolean;
  /** The compute target the loaded model runs on. */
  loadedCompute: ComputeChoice | null;
  /** The compute target the next load uses. */
  compute: ComputeChoice;
  /** The selected model's RAM, or null when it cannot be shown. */
  ram: SelectedRam | null;
  /** The buttons to show, primary first. */
  actions: PickerAction[];
  /** A load or unload is running. The primary button shows a spinner and everything is disabled. */
  busy: boolean;
  /** The GenieX CLI is missing, so a load cannot start. */
  cliLocked: boolean;
  onAction: (id: PickerActionId) => void;
  onComputeChange: (next: ComputeChoice) => void;
  onManageModels: () => void;
}

/**
 * The left column of the chat model popover: the selected model's name, facts, capability icons and RAM; the
 * compute choice; then the actions and "Manage models". Choosing a compute only remembers it. It applies on the
 * next Load or Reload.
 */
export function SelectedModelPanel({
  model,
  loaded,
  loadedCompute,
  compute,
  ram,
  actions,
  busy,
  cliLocked,
  onAction,
  onComputeChange,
  onManageModels,
}: SelectedModelPanelProps) {
  const badges = useModelCapabilityBadges(model?.name ?? null);
  const controlsLocked = busy || cliLocked;

  return (
    <>
      {model ? (
        <ModelSummary
          name={shortName(model.name)}
          lines={factLinesOf(model, loaded, loadedCompute)}
          badges={badges}
        />
      ) : (
        <Meta>No model selected.</Meta>
      )}

      {ram && <ModelRamBlock ram={ram} />}

      <Flex direction="column" gap="xxs" align="stretch">
        <Flex align="center" justify="between" gap="s" wrap>
          <Body>Run on</Body>
          <SegmentedControl
            options={COMPUTE_OPTIONS}
            value={compute}
            onChange={onComputeChange}
            disabled={controlsLocked}
            aria-label="Compute target"
          />
        </Flex>
        <Flex justify="end">
          <Meta>{COMPUTE_CHOICE_META[compute].hint}</Meta>
        </Flex>
      </Flex>

      <Flex direction="column" gap="s" align="stretch">
        {actions.map((action) => {
          const isPrimary = action.appearance === "primary";
          return (
            <Button
              key={action.id}
              appearance={action.appearance}
              icon={isPrimary && busy ? <Spinner size="tiny" /> : undefined}
              disabled={busy || (action.id !== "unload" && cliLocked)}
              onClick={() => onAction(action.id)}
            >
              {action.label}
            </Button>
          );
        })}
        <Button appearance="subtle" onClick={onManageModels}>
          Manage models
        </Button>
      </Flex>
    </>
  );
}
