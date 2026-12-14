import type { AudioTask, EnhanceKind, SpeechForm, SpeechVoice } from "../../../types";
import { ENHANCE_OUTPUT_INFO_LABEL, enhanceOutputHelp } from "../../../utils/audioText";
import { Flex } from "../../ui/Flex/Flex";
import { InfoTooltip } from "../../ui/InfoTooltip/InfoTooltip";
import { EnhanceSettings } from "./EnhanceSettings";
import { SpeakSettings } from "./SpeakSettings";

interface AudioSettingsProps {
  task: AudioTask;
  form: SpeechForm;
  onFormChange: (patch: Partial<SpeechForm>) => void;
  /** The speaking model's voices, for the speak task. */
  voices: SpeechVoice[];
  /** The voice in use, resolved from the form. */
  voiceId: number | null;
  /** A model that copies a voice hides the voice and speed fields: its reference clip is the input. */
  needsReference: boolean;
  enhanceKind: EnhanceKind;
  onEnhanceKindChange: (kind: EnhanceKind) => void;
}

/**
 * The quick controls of the task, in the composer's button row: the voice and speed for speak, the clean up or split
 * choice for enhance, and nothing for transcribe or a voice-copying model.
 */
export function AudioSettings({
  task,
  form,
  onFormChange,
  voices,
  voiceId,
  needsReference,
  enhanceKind,
  onEnhanceKindChange,
}: AudioSettingsProps) {
  const showSpeak = task === "speak" && !needsReference;
  if (!showSpeak && task !== "enhance") return null;

  return (
    <Flex gap="s" align="center" wrap>
      {showSpeak && (
        <SpeakSettings
          voices={voices}
          voiceId={voiceId}
          speed={form.speed}
          onVoiceChange={(id) => onFormChange({ voiceId: id })}
          onSpeedChange={(speed) => onFormChange({ speed })}
        />
      )}
      {task === "enhance" && (
        <>
          <EnhanceSettings value={enhanceKind} onChange={onEnhanceKindChange} />
          <InfoTooltip label={ENHANCE_OUTPUT_INFO_LABEL} help={enhanceOutputHelp(enhanceKind)} />
        </>
      )}
    </Flex>
  );
}
