import { Dropdown, Option, SpinButton } from "@fluentui/react-components";
import type { SettingWarnings } from "../../../utils/modelCapabilities";
import {
  DEFAULT_LOAD_SETTINGS,
  type LoadTimeSettingKey,
  SPEC_TYPES,
} from "../../../utils/modelSettings";
import { spinNumber } from "../../../utils/spinValue";
import { DraftTextField } from "../../ui/DraftTextField/DraftTextField";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { BodyStrong } from "../../ui/Typography/Typography";
import SettingField from "../SettingField/SettingField";
import type { ModelSettingsForm } from "../useModelSettingsForm";
import type { SettingReasons } from "./types";

interface Props {
  form: ModelSettingsForm;
  reasons: SettingReasons;
  /** The load-time settings that are locked, with the reason. */
  locks: Partial<Record<LoadTimeSettingKey, string>>;
  warnings: SettingWarnings;
}

/** llama.cpp-only load settings, collapsed by default: GPU layers and speculative decoding. */
export default function AdvancedSection({ form, reasons, locks, warnings }: Props) {
  const { settings, problems, changeNow, changeNumber } = form;
  const specOff = !!reasons.spec;

  return (
    <SettingsExpander title="Advanced (llama.cpp)">
      <SettingField
        label="GPU layers"
        info="How many model layers run on the GPU or NPU. -1 offloads all of them."
        disabledReason={reasons.ngl}
        lockedReason={locks.ngl}
        warning={warnings.ngl}
        problem={problems.ngl}
      >
        <SpinButton
          aria-label="GPU layers"
          disabled={!!reasons.ngl || !!locks.ngl}
          value={settings.ngl ?? DEFAULT_LOAD_SETTINGS.ngl}
          min={-1}
          max={999}
          onChange={(_, data) => changeNumber("ngl", spinNumber(data))}
        />
      </SettingField>

      <BodyStrong>Speculative decoding</BodyStrong>

      <SettingField
        label="Speculation type"
        info="Drafts tokens ahead and checks them in one pass, which can speed up generation. Off uses no speculation."
        disabledReason={reasons.spec}
        lockedReason={locks.specType}
        warning={warnings.spec}
      >
        <Dropdown
          aria-label="Speculation type"
          disabled={specOff || !!locks.specType}
          value={settings.specType ? settings.specType : "Off"}
          selectedOptions={[settings.specType ?? ""]}
          onOptionSelect={(_, data) => changeNow("specType", data.optionValue || undefined)}
        >
          <Option value="">Off</Option>
          {SPEC_TYPES.map((type) => (
            <Option key={type} value={type}>
              {type}
            </Option>
          ))}
        </Dropdown>
      </SettingField>

      <SettingField
        label="Draft model"
        info="Model that drafts the tokens for draft-* types. Use a catalogue name (org/repo:precision) or a local GGUF path."
        disabledReason={reasons.draftModel}
        lockedReason={locks.specDraftModel}
        warning={warnings.draftModel}
        block
      >
        <DraftTextField
          ariaLabel="Draft model"
          className="model-settings__full-width"
          disabled={!!reasons.draftModel || !!locks.specDraftModel}
          value={settings.specDraftModel ?? ""}
          onCommit={(text) => changeNow("specDraftModel", text || undefined)}
        />
      </SettingField>

      <SettingField
        label="Draft tokens"
        info="Most tokens drafted in one step. Empty uses the server default of 3."
        disabledReason={reasons.spec}
        lockedReason={locks.specNMax}
        problem={problems.specNMax}
      >
        <SpinButton
          aria-label="Draft tokens"
          disabled={specOff || !!locks.specNMax}
          value={settings.specNMax ?? null}
          placeholder="Default (3)"
          min={1}
          max={32}
          onChange={(_, data) => changeNumber("specNMax", spinNumber(data))}
        />
      </SettingField>

      <SettingField
        label="Min draft tokens"
        info="Fewest tokens drafted in one step. 0 uses the llama.cpp default."
        disabledReason={reasons.spec}
        lockedReason={locks.specNMin}
        problem={problems.specNMin}
      >
        <SpinButton
          aria-label="Min draft tokens"
          disabled={specOff || !!locks.specNMin}
          value={settings.specNMin ?? null}
          placeholder="Default (0)"
          min={0}
          max={32}
          onChange={(_, data) => changeNumber("specNMin", spinNumber(data))}
        />
      </SettingField>

      <SettingField
        label="Min draft probability"
        info="Drafting stops when a token's probability falls below this value. 0 uses the llama.cpp default."
        disabledReason={reasons.spec}
        lockedReason={locks.specPMin}
        problem={problems.specPMin}
      >
        <SpinButton
          aria-label="Min draft probability"
          disabled={specOff || !!locks.specPMin}
          value={settings.specPMin ?? null}
          placeholder="Default (0)"
          min={0}
          max={1}
          step={0.05}
          onChange={(_, data) => changeNumber("specPMin", spinNumber(data))}
        />
      </SettingField>
    </SettingsExpander>
  );
}
