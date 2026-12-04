import { SpinButton } from "@fluentui/react-components";
import { isRejected, rejectedReason } from "../../../utils/capabilityStatus";
import { REPETITION_PENALTY_DECIMALS, SAMPLING_RANGES } from "../../../utils/modelSettings";
import { spinDisplayValue, spinNumber } from "../../../utils/spinValue";
import { CompactSlider } from "../../ui/CompactSlider/CompactSlider";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
import SettingField from "../SettingField/SettingField";
import type { ModelSettingsForm } from "../useModelSettingsForm";
import type { CapabilityMap } from "./types";

interface Props {
  form: ModelSettingsForm;
  caps: CapabilityMap;
}

/** Sampling settings: temperature, the top-k and top-p cuts, and the repetition penalties. */
export default function SamplerSection({ form, caps }: Props) {
  const { settings, update } = form;
  const temperature = settings.temperature ?? 0.7;
  const topP = settings.topP ?? 0.9;
  const minP = settings.minP ?? 0.05;
  const repetitionPenalty = settings.repetitionPenalty ?? 1.1;

  return (
    <SettingSection
      value="sampling"
      title="Sampling"
      description="Shapes how each reply is picked."
    >
      <SettingField
        label="Temperature"
        info="Randomness. Lower gives more focused replies, higher gives more varied ones."
        disabledReason={rejectedReason(caps.temperature)}
      >
        <CompactSlider
          label="Temperature"
          disabled={isRejected(caps.temperature)}
          min={SAMPLING_RANGES.temperature.min}
          max={SAMPLING_RANGES.temperature.max}
          step={SAMPLING_RANGES.temperature.step}
          value={temperature}
          onChange={(value) => update("temperature", value)}
        />
      </SettingField>

      <SettingField
        label="Top P"
        info="Sample only from the smallest set of tokens whose probabilities add up to this value."
        disabledReason={rejectedReason(caps.topP)}
      >
        <CompactSlider
          label="Top P"
          disabled={isRejected(caps.topP)}
          min={SAMPLING_RANGES.topP.min}
          max={SAMPLING_RANGES.topP.max}
          step={SAMPLING_RANGES.topP.step}
          value={topP}
          onChange={(value) => update("topP", value)}
        />
      </SettingField>

      <SettingField
        label="Top K"
        info="Sample only from the K most likely next tokens. Lower is more focused."
        disabledReason={rejectedReason(caps.topK)}
      >
        <SpinButton
          disabled={isRejected(caps.topK)}
          value={settings.topK ?? 40}
          min={SAMPLING_RANGES.topK.min}
          max={SAMPLING_RANGES.topK.max}
          onChange={(_, data) => {
            const value = spinNumber(data, SAMPLING_RANGES.topK.min, SAMPLING_RANGES.topK.max);
            if (value != null) update("topK", value);
          }}
        />
      </SettingField>

      <SettingField
        label="Min P"
        info="Drop tokens whose probability is below this fraction of the most likely token's."
        disabledReason={rejectedReason(caps.minP)}
      >
        <CompactSlider
          label="Min P"
          disabled={isRejected(caps.minP)}
          min={SAMPLING_RANGES.minP.min}
          max={SAMPLING_RANGES.minP.max}
          step={SAMPLING_RANGES.minP.step}
          value={minP}
          onChange={(value) => update("minP", value)}
        />
      </SettingField>

      <SettingField
        label="Repetition penalty"
        info="Lowers the chance of repeating tokens already used. 1 means no penalty."
        disabledReason={rejectedReason(caps.repetitionPenalty)}
      >
        <SpinButton
          disabled={isRejected(caps.repetitionPenalty)}
          value={repetitionPenalty}
          displayValue={spinDisplayValue(repetitionPenalty, REPETITION_PENALTY_DECIMALS)}
          min={SAMPLING_RANGES.repetitionPenalty.min}
          max={SAMPLING_RANGES.repetitionPenalty.max}
          step={SAMPLING_RANGES.repetitionPenalty.step}
          onChange={(_, data) => {
            const value = spinNumber(
              data,
              SAMPLING_RANGES.repetitionPenalty.min,
              SAMPLING_RANGES.repetitionPenalty.max,
            );
            if (value != null) update("repetitionPenalty", value);
          }}
        />
      </SettingField>

      <SettingField
        label="Presence penalty"
        info="Lowers the chance of any token that has already appeared, which nudges the reply toward new topics. Empty means unset."
        disabledReason={rejectedReason(caps.presencePenalty)}
      >
        <SpinButton
          disabled={isRejected(caps.presencePenalty)}
          value={settings.presencePenalty ?? null}
          placeholder="Unset"
          min={-2}
          max={2}
          step={0.1}
          onChange={(_, data) => update("presencePenalty", spinNumber(data, -2, 2) ?? undefined)}
        />
      </SettingField>

      <SettingField
        label="Frequency penalty"
        info="Lowers the chance of a token in proportion to how often it has appeared. Empty means unset."
        disabledReason={rejectedReason(caps.frequencyPenalty)}
      >
        <SpinButton
          disabled={isRejected(caps.frequencyPenalty)}
          value={settings.frequencyPenalty ?? null}
          placeholder="Unset"
          min={-2}
          max={2}
          step={0.1}
          onChange={(_, data) => update("frequencyPenalty", spinNumber(data, -2, 2) ?? undefined)}
        />
      </SettingField>
    </SettingSection>
  );
}
