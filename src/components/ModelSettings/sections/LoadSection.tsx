import { Dropdown, Option, SpinButton } from "@fluentui/react-components";
import { useRamEstimateStore } from "../../../stores/ramEstimateStore";
import type { SettingWarnings } from "../../../utils/modelCapabilities";
import { estimatedRamLabel, type StoredRam } from "../../../utils/modelRam";
import {
  contextWindowFor,
  DEFAULT_CONTEXT_WINDOW,
  type LoadTimeSettingKey,
  modelNumberRule,
  POWER_MODES,
} from "../../../utils/modelSettings";
import { spinNumber } from "../../../utils/spinValue";
import { useContextMemory } from "../../shell/SystemUsage/useContextMemory";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import SettingField from "../SettingField/SettingField";
import type { ModelSettingsForm } from "../useModelSettingsForm";
import type { SettingReasons } from "./types";

interface Props {
  form: ModelSettingsForm;
  /** The model shown, with its `:precision` when it has one. */
  modelName: string;
  /** The model's settings key, under which its stored RAM is kept. */
  settingsKey: string;
  reasons: SettingReasons;
  /** The load-time settings that are locked, with the reason. Empty when the model is not loaded. */
  locks: Partial<Record<LoadTimeSettingKey, string>>;
  warnings: SettingWarnings;
}

/** The load settings: the context window and the power mode. The llama.cpp settings sit in their own section. */
export default function LoadSection({
  form,
  modelName,
  settingsKey,
  reasons,
  locks,
  warnings,
}: Props) {
  const { settings, nativeContext, problems, changeNow, changeNumber } = form;
  const { range: contextRange } = modelNumberRule("nctx", nativeContext);
  // The window in the field, edited or not. It is what the estimate below is for.
  const contextWindow = contextWindowFor(settings, nativeContext) ?? DEFAULT_CONTEXT_WINDOW;
  const stored: StoredRam | undefined = useRamEstimateStore((s) => s.ramByModel[settingsKey]);
  // A fixed window (QAIRT bundle) has no estimate to follow, so the figure is only read when it is editable.
  const editable = !reasons.nctx;
  const kvBytes = useContextMemory(editable ? modelName : null, contextWindow, true);
  const ramLabel = editable ? estimatedRamLabel(stored, kvBytes) : null;

  return (
    <SettingsExpander
      title="Load"
      description="Set when the model loads. The compute target is chosen in the header."
      defaultOpen
    >
      <SettingField
        label="Context window"
        info="Context length in tokens the server allocates. The default is the model's context length, up to 8K. Larger windows use more memory."
        description={ramLabel ?? undefined}
        disabledReason={reasons.nctx}
        lockedReason={locks.nctx}
        warning={warnings.nctx}
        problem={problems.nctx}
      >
        <SpinButton
          aria-label="Context window"
          disabled={!!reasons.nctx || !!locks.nctx}
          value={contextWindow}
          min={contextRange.min}
          max={contextRange.max}
          step={512}
          onChange={(_, data) => changeNumber("nctx", spinNumber(data))}
        />
      </SettingField>

      <SettingField
        label="Power mode"
        info="HTP power and clock management. Burst is the server default and gives the highest speed."
        lockedReason={locks.powerMode}
      >
        <Dropdown
          aria-label="Power mode"
          disabled={!!locks.powerMode}
          value={settings.powerMode ? settings.powerMode.replaceAll("_", " ") : "Default (burst)"}
          selectedOptions={[settings.powerMode ?? ""]}
          onOptionSelect={(_, data) => changeNow("powerMode", data.optionValue || undefined)}
        >
          <Option value="">Default (burst)</Option>
          {POWER_MODES.map((mode) => (
            <Option key={mode} value={mode}>
              {mode.replaceAll("_", " ")}
            </Option>
          ))}
        </Dropdown>
      </SettingField>
    </SettingsExpander>
  );
}
