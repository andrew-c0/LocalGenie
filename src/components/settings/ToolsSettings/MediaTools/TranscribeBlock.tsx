import { useSavedPreference } from "../../../../hooks/useSavedPreference";
import {
  loadToolTranscribeModel,
  saveToolTranscribeModel,
} from "../../../../services/playgroundToolSettings";
import { useSpeechStore } from "../../../../stores/speechStore";
import { pickTranscribeModel } from "../../../../utils/appToolModels";
import { TRANSCRIBE_SETUP_LEAD, transcribeModelChoices } from "../../../../utils/mediaToolSettings";
import { OptionDropdown } from "../../../ui/OptionDropdown/OptionDropdown";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { SetupLine } from "./SetupLine";

/**
 * The speech to text model the Transcribe audio tool uses, under its tool row. It lists the installed speech to text
 * models and shows the one the tool would use now. Nothing is shown until the Playground catalog is read.
 */
export function TranscribeBlock() {
  const models = useSpeechStore((s) => s.models);
  const [savedId, saveModelId] = useSavedPreference(
    loadToolTranscribeModel,
    saveToolTranscribeModel,
    "the speech to text model",
  );

  if (models === null) return null;
  const model = pickTranscribeModel(savedId, models);
  if (!model) return <SetupLine lead={TRANSCRIBE_SETUP_LEAD} />;

  return (
    <SettingsRowCard
      title="Speech to text model"
      help="The installed speech to text model the tool transcribes with. Picking one here does not change the Playground's choice."
    >
      <OptionDropdown
        ariaLabel="Speech to text model"
        options={transcribeModelChoices(models)}
        value={model.id}
        onChange={saveModelId}
      />
    </SettingsRowCard>
  );
}
