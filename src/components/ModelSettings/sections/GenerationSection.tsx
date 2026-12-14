import { SpinButton, Switch } from "@fluentui/react-components";
import type { ModelCapabilities } from "../../../types";
import { isRejected, rejectedReason } from "../../../utils/capabilityStatus";
import { thinkingNote } from "../../../utils/modelCapabilities";
import { SAMPLING_RANGES } from "../../../utils/modelSettings";
import { spinNumber } from "../../../utils/spinValue";
import { DraftTextField } from "../../ui/DraftTextField/DraftTextField";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import SettingField from "../SettingField/SettingField";
import type { ModelSettingsForm } from "../useModelSettingsForm";
import type { CapabilityMap } from "./types";

interface Props {
  form: ModelSettingsForm;
  caps: CapabilityMap;
  capabilities: ModelCapabilities | null;
}

/** Reply settings: the length cap, the seed, thinking and the grammar. */
export default function GenerationSection({ form, caps, capabilities }: Props) {
  const { settings, problems, changeNow, changeNumber } = form;

  return (
    <SettingsExpander title="Reply">
      <SettingField
        label="Max tokens"
        info="Longest reply allowed, in tokens. Empty uses the server default of 2048."
        disabledReason={rejectedReason(caps.maxTokens)}
        problem={problems.maxTokens}
      >
        <SpinButton
          aria-label="Max tokens"
          disabled={isRejected(caps.maxTokens)}
          value={settings.maxTokens ?? null}
          placeholder="Unset (no limit)"
          min={SAMPLING_RANGES.maxTokens.min}
          max={SAMPLING_RANGES.maxTokens.max}
          step={SAMPLING_RANGES.maxTokens.step}
          onChange={(_, data) => changeNumber("maxTokens", spinNumber(data))}
        />
      </SettingField>

      <SettingField
        label="Seed"
        info="Fixes the random seed, so the same prompt and settings give the same reply. Empty means random."
        disabledReason={rejectedReason(caps.seed)}
        problem={problems.seed}
      >
        <SpinButton
          aria-label="Seed"
          disabled={isRejected(caps.seed)}
          value={settings.seed ?? null}
          placeholder="Random"
          step={1}
          onChange={(_, data) => changeNumber("seed", spinNumber(data))}
        />
      </SettingField>

      <SettingField
        label="Think mode"
        info="Lets reasoning models think before they answer. The thinking is shown above the reply."
        note={thinkingNote(capabilities)}
        disabledReason={rejectedReason(caps.thinking)}
      >
        <Switch
          aria-label="Think before answering"
          disabled={isRejected(caps.thinking)}
          checked={settings.think ?? true}
          onChange={(_, data) => changeNow("think", data.checked)}
        />
      </SettingField>

      <SettingField
        label="Grammar"
        info="Constrains the reply to a GBNF grammar, for example to force JSON or a fixed set of answers. Empty means unconstrained."
        disabledReason={rejectedReason(caps.grammarString)}
        block
      >
        <DraftTextField
          ariaLabel="Grammar"
          multiline
          className="model-settings__textarea"
          disabled={isRejected(caps.grammarString)}
          value={settings.grammarString ?? ""}
          placeholder="Optional GBNF grammar…"
          onCommit={(text) => changeNow("grammarString", text || undefined)}
        />
      </SettingField>
    </SettingsExpander>
  );
}
