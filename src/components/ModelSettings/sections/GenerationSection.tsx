import { SpinButton, Switch, Textarea } from "@fluentui/react-components";
import type { ModelCapabilities } from "../../../types";
import { isRejected, rejectedReason } from "../../../utils/capabilityStatus";
import { thinkingNote } from "../../../utils/modelCapabilities";
import { SAMPLING_RANGES } from "../../../utils/modelSettings";
import { spinNumber } from "../../../utils/spinValue";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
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
  const { settings, update } = form;

  return (
    <SettingSection value="reply" title="Reply">
      <SettingField
        label="Max tokens"
        info="Longest reply allowed, in tokens. Empty uses the server default of 2048."
        disabledReason={rejectedReason(caps.maxTokens)}
      >
        <SpinButton
          disabled={isRejected(caps.maxTokens)}
          value={settings.maxTokens ?? null}
          placeholder="Unset (no limit)"
          min={SAMPLING_RANGES.maxTokens.min}
          max={SAMPLING_RANGES.maxTokens.max}
          step={SAMPLING_RANGES.maxTokens.step}
          onChange={(_, data) => {
            // Clearing the field unsets the value so max_tokens is omitted.
            update(
              "maxTokens",
              spinNumber(data, SAMPLING_RANGES.maxTokens.min, SAMPLING_RANGES.maxTokens.max) ??
                undefined,
            );
          }}
        />
      </SettingField>

      <SettingField
        label="Seed"
        info="Fixes the random seed, so the same prompt and settings give the same reply. Empty means random."
        disabledReason={rejectedReason(caps.seed)}
      >
        <SpinButton
          disabled={isRejected(caps.seed)}
          value={settings.seed ?? null}
          placeholder="Random"
          step={1}
          onChange={(_, data) => update("seed", spinNumber(data) ?? undefined)}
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
          onChange={(_, data) => update("think", data.checked)}
        />
      </SettingField>

      <SettingField
        label="Grammar"
        info="Constrains the reply to a GBNF grammar, for example to force JSON or a fixed set of answers. Empty means unconstrained."
        disabledReason={rejectedReason(caps.grammarString)}
        block
      >
        <Textarea
          className="model-settings__textarea"
          disabled={isRejected(caps.grammarString)}
          value={settings.grammarString ?? ""}
          onChange={(_, data) => update("grammarString", data.value || undefined)}
          placeholder="Optional GBNF grammar…"
        />
      </SettingField>
    </SettingSection>
  );
}
