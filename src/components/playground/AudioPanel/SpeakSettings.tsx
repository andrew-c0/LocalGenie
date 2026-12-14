import type { SpeechVoice } from "../../../types";
import { SPEED_MAX, SPEED_MIN, SPEED_STEP, voiceOptions } from "../../../utils/speech";
import { SPEED_HELP } from "../../../utils/speechText";
import { CompactSlider } from "../../ui/CompactSlider/CompactSlider";
import { Flex } from "../../ui/Flex/Flex";
import { InfoTooltip } from "../../ui/InfoTooltip/InfoTooltip";
import { OptionDropdown } from "../../ui/OptionDropdown/OptionDropdown";
import { Meta } from "../../ui/Typography/Typography";
import "./SpeakSettings.css";

interface SpeakSettingsProps {
  voices: SpeechVoice[];
  /** The voice in use, or null when the model has none. */
  voiceId: number | null;
  speed: number;
  onVoiceChange: (voiceId: number) => void;
  onSpeedChange: (speed: number) => void;
}

/**
 * The voice and speed of a text to speech model, as quick controls on one row. The voice is a dropdown; the speed is a
 * short slider with its value beside it and an info icon for what it does.
 */
export function SpeakSettings({
  voices,
  voiceId,
  speed,
  onVoiceChange,
  onSpeedChange,
}: SpeakSettingsProps) {
  return (
    <Flex gap="xl" align="center" wrap className="speak-settings">
      <div className="speak-settings__voice">
        <OptionDropdown
          ariaLabel="Voice"
          fullWidth
          options={voiceOptions(voices)}
          value={voiceId === null ? null : String(voiceId)}
          onChange={(value) => onVoiceChange(Number(value))}
          disabled={voiceId === null}
        />
      </div>
      <Flex gap="m" align="center">
        <Meta>Speed</Meta>
        <div className="speak-settings__speed">
          <CompactSlider
            fill
            label="Speed"
            min={SPEED_MIN}
            max={SPEED_MAX}
            step={SPEED_STEP}
            value={speed}
            format={(value) => `${value.toFixed(2)}x`}
            onChange={onSpeedChange}
          />
        </div>
        <InfoTooltip label="About the speed" help={SPEED_HELP} />
      </Flex>
    </Flex>
  );
}
