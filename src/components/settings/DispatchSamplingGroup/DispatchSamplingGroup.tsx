import { SpinButton } from "@fluentui/react-components";
import { REPETITION_PENALTY_DECIMALS, SAMPLING_RANGES } from "../../../utils/modelSettings";
import { spinDisplayValue, spinNumber } from "../../../utils/spinValue";
import { CompactSlider } from "../../ui/CompactSlider/CompactSlider";
import { Flex } from "../../ui/Flex/Flex";
import { SettingRow } from "../../ui/SettingRow/SettingRow";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
import { Meta } from "../../ui/Typography/Typography";
import type { DispatchSamplingDraft } from "./useDispatchSamplingDraft";

/** The optional fields are left unset by default: the model's own value applies. */
const UNSET_HINT = "Empty uses the model's value.";

interface Props {
  draft: DispatchSamplingDraft;
}

/** The Dispatch sampling section. It edits the draft; the card's footer saves it. Load settings are not here. */
export default function DispatchSamplingGroup({ draft }: Props) {
  const { draft: profile, problem, updateDraft } = draft;

  return (
    <SettingSection
      value="dispatch"
      title="Dispatch sampling"
      description="Used by every Dispatch conversation, whatever model is loaded."
    >
      <SettingRow
        label="Temperature"
        help="Randomness. Lower gives more consistent replies and tool use."
      >
        <CompactSlider
          label="Temperature"
          min={SAMPLING_RANGES.temperature.min}
          max={SAMPLING_RANGES.temperature.max}
          step={SAMPLING_RANGES.temperature.step}
          value={profile.temperature}
          onChange={(value) => updateDraft({ temperature: value })}
        />
      </SettingRow>

      <SettingRow
        label="Top P"
        help="Sample only from the most likely tokens that add up to this share."
      >
        <CompactSlider
          label="Top P"
          min={SAMPLING_RANGES.topP.min}
          max={SAMPLING_RANGES.topP.max}
          step={SAMPLING_RANGES.topP.step}
          value={profile.topP}
          onChange={(value) => updateDraft({ topP: value })}
        />
      </SettingRow>

      <SettingRow
        label="Repetition penalty"
        help="Lowers the chance of repeating tokens. 1 means none."
      >
        <SpinButton
          value={profile.repetitionPenalty}
          displayValue={spinDisplayValue(profile.repetitionPenalty, REPETITION_PENALTY_DECIMALS)}
          min={SAMPLING_RANGES.repetitionPenalty.min}
          max={SAMPLING_RANGES.repetitionPenalty.max}
          step={SAMPLING_RANGES.repetitionPenalty.step}
          onChange={(_, data) => {
            const value = spinNumber(
              data,
              SAMPLING_RANGES.repetitionPenalty.min,
              SAMPLING_RANGES.repetitionPenalty.max,
            );
            if (value != null) updateDraft({ repetitionPenalty: value });
          }}
        />
      </SettingRow>

      <SettingRow label="Top K" help={`Sample only from the K most likely tokens. ${UNSET_HINT}`}>
        <SpinButton
          value={profile.topK ?? null}
          placeholder="Model's value"
          min={SAMPLING_RANGES.topK.min}
          max={SAMPLING_RANGES.topK.max}
          step={SAMPLING_RANGES.topK.step}
          onChange={(_, data) =>
            updateDraft({
              topK:
                spinNumber(data, SAMPLING_RANGES.topK.min, SAMPLING_RANGES.topK.max) ?? undefined,
            })
          }
        />
      </SettingRow>

      <SettingRow
        label="Min P"
        help={`Drop tokens whose probability is below this fraction of the most likely token's. ${UNSET_HINT}`}
      >
        <SpinButton
          value={profile.minP ?? null}
          placeholder="Model's value"
          min={SAMPLING_RANGES.minP.min}
          max={SAMPLING_RANGES.minP.max}
          step={SAMPLING_RANGES.minP.step}
          onChange={(_, data) =>
            updateDraft({
              minP:
                spinNumber(data, SAMPLING_RANGES.minP.min, SAMPLING_RANGES.minP.max) ?? undefined,
            })
          }
        />
      </SettingRow>

      <SettingRow label="Max tokens" help={`Longest reply in tokens. ${UNSET_HINT}`}>
        <SpinButton
          value={profile.maxTokens ?? null}
          placeholder="Model's value"
          min={SAMPLING_RANGES.maxTokens.min}
          max={SAMPLING_RANGES.maxTokens.max}
          step={SAMPLING_RANGES.maxTokens.step}
          onChange={(_, data) =>
            updateDraft({
              maxTokens:
                spinNumber(data, SAMPLING_RANGES.maxTokens.min, SAMPLING_RANGES.maxTokens.max) ??
                undefined,
            })
          }
        />
      </SettingRow>

      <Flex direction="column" gap="xs">
        {problem && <Meta>{problem}</Meta>}
        <Meta>
          Idle models unload after the keepalive set in Settings &gt; Application &amp; Runtime &gt;
          Server.
        </Meta>
      </Flex>
    </SettingSection>
  );
}
