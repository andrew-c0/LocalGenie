import { useSavedPreference } from "../../../../hooks/useSavedPreference";
import {
  loadToolSpeechModel,
  loadToolSpeechVoice,
  saveToolSpeechModel,
  saveToolSpeechVoice,
} from "../../../../services/playgroundToolSettings";
import { useSpeechStore } from "../../../../stores/speechStore";
import { pickSpeechModel, pickVoiceId } from "../../../../utils/appToolModels";
import {
  SPEECH_SETUP_LEAD,
  speechModelChoices,
  voiceChoices,
} from "../../../../utils/mediaToolSettings";
import { OptionDropdown } from "../../../ui/OptionDropdown/OptionDropdown";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { SetupLine } from "./SetupLine";

/**
 * The model and voice the Speak text tool uses, under its tool row. The voices are the chosen model's own; a voice the
 * model does not have falls back to its first one. Nothing is shown until the Playground catalog is read.
 */
export function SpeechBlock() {
  const models = useSpeechStore((s) => s.models);
  const [savedModelId, saveModelId] = useSavedPreference(
    loadToolSpeechModel,
    saveToolSpeechModel,
    "the speech model",
  );
  const [savedVoice, saveVoice] = useSavedPreference(
    loadToolSpeechVoice,
    saveToolSpeechVoice,
    "the speech voice",
  );

  if (models === null) return null;
  const model = pickSpeechModel(savedModelId, models);
  if (!model) return <SetupLine lead={SPEECH_SETUP_LEAD} />;
  const voiceId = pickVoiceId(savedVoice, model.voices);

  return (
    <>
      <SettingsRowCard
        title="Speech model"
        help="The installed text to speech model the tool reads with. Picking one here does not change the Playground's choice."
      >
        <OptionDropdown
          ariaLabel="Speech model"
          options={speechModelChoices(models)}
          value={model.id}
          onChange={saveModelId}
        />
      </SettingsRowCard>
      {voiceId !== null && (
        <SettingsRowCard title="Voice">
          <OptionDropdown
            ariaLabel="Voice"
            options={voiceChoices(model.voices)}
            value={String(voiceId)}
            onChange={(value) => saveVoice(Number(value))}
          />
        </SettingsRowCard>
      )}
    </>
  );
}
