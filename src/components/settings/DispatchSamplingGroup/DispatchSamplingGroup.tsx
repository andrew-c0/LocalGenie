import { SpinButton } from "@fluentui/react-components";
import type { DispatchSampling, DispatchSamplingKey } from "../../../utils/dispatchSampling";
import { REPETITION_PENALTY_DECIMALS, SAMPLING_RANGES } from "../../../utils/modelSettings";
import { spinDisplayValue, spinNumber } from "../../../utils/spinValue";
import { CompactSlider } from "../../ui/CompactSlider/CompactSlider";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import type { DispatchProblems } from "./useDispatchSamplingDraft";

/** The optional fields are left unset by default: the model's own value applies. */
const UNSET_HINT = "Empty uses the model's value.";
/** Shown under Max tokens when no problem is: an idle model unloads after the server keepalive. */
const KEEPALIVE_NOTE = "Idle models unload after the Server keepalive (Application & Runtime).";

interface Props {
  profile: DispatchSampling;
  problems: DispatchProblems;
  /** Sets a number field; the page checks it and saves it. */
  onNumber: (key: DispatchSamplingKey, value: number | null) => void;
}

/** The Dispatch sampling card. Each change is saved as it is made. Load settings are not here. */
export default function DispatchSamplingGroup({ profile, problems, onNumber }: Props) {
  return (
    <SettingsExpander
      title="Dispatch sampling"
      description="Used by every Dispatch conversation, whatever model is loaded."
      defaultOpen
    >
      <SettingsRowCard
        title="Temperature"
        help="Randomness. Lower gives more consistent replies and tool use."
      >
        <CompactSlider
          label="Temperature"
          min={SAMPLING_RANGES.temperature.min}
          max={SAMPLING_RANGES.temperature.max}
          step={SAMPLING_RANGES.temperature.step}
          value={profile.temperature}
          onChange={(value) => onNumber("temperature", value)}
        />
      </SettingsRowCard>

      <SettingsRowCard
        title="Top P"
        help="Sample only from the most likely tokens that add up to this share."
      >
        <CompactSlider
          label="Top P"
          min={SAMPLING_RANGES.topP.min}
          max={SAMPLING_RANGES.topP.max}
          step={SAMPLING_RANGES.topP.step}
          value={profile.topP}
          onChange={(value) => onNumber("topP", value)}
        />
      </SettingsRowCard>

      <SettingsRowCard
        title="Repetition penalty"
        help="Lowers the chance of repeating tokens. 1 means none."
        message={problems.repetitionPenalty ?? null}
      >
        <SpinButton
          aria-label="Repetition penalty"
          value={profile.repetitionPenalty}
          displayValue={spinDisplayValue(profile.repetitionPenalty, REPETITION_PENALTY_DECIMALS)}
          min={SAMPLING_RANGES.repetitionPenalty.min}
          max={SAMPLING_RANGES.repetitionPenalty.max}
          step={SAMPLING_RANGES.repetitionPenalty.step}
          onChange={(_, data) => onNumber("repetitionPenalty", spinNumber(data))}
        />
      </SettingsRowCard>

      <SettingsRowCard
        title="Top K"
        help={`Sample only from the K most likely tokens. ${UNSET_HINT}`}
        message={problems.topK ?? null}
      >
        <SpinButton
          aria-label="Top K"
          value={profile.topK ?? null}
          placeholder="Model's value"
          min={SAMPLING_RANGES.topK.min}
          max={SAMPLING_RANGES.topK.max}
          step={SAMPLING_RANGES.topK.step}
          onChange={(_, data) => onNumber("topK", spinNumber(data))}
        />
      </SettingsRowCard>

      <SettingsRowCard
        title="Min P"
        help={`Drop tokens whose probability is below this fraction of the most likely token's. ${UNSET_HINT}`}
        message={problems.minP ?? null}
      >
        <SpinButton
          aria-label="Min P"
          value={profile.minP ?? null}
          placeholder="Model's value"
          min={SAMPLING_RANGES.minP.min}
          max={SAMPLING_RANGES.minP.max}
          step={SAMPLING_RANGES.minP.step}
          onChange={(_, data) => onNumber("minP", spinNumber(data))}
        />
      </SettingsRowCard>

      <SettingsRowCard
        title="Max tokens"
        help={`Longest reply in tokens. ${UNSET_HINT}`}
        message={problems.maxTokens ?? KEEPALIVE_NOTE}
        messageTone={problems.maxTokens ? "error" : "neutral"}
      >
        <SpinButton
          aria-label="Max tokens"
          value={profile.maxTokens ?? null}
          placeholder="Model's value"
          min={SAMPLING_RANGES.maxTokens.min}
          max={SAMPLING_RANGES.maxTokens.max}
          step={SAMPLING_RANGES.maxTokens.step}
          onChange={(_, data) => onNumber("maxTokens", spinNumber(data))}
        />
      </SettingsRowCard>
    </SettingsExpander>
  );
}
