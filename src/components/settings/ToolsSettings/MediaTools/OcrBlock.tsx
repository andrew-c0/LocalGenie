import { useSavedPreference } from "../../../../hooks/useSavedPreference";
import { loadToolOcrModel, saveToolOcrModel } from "../../../../services/playgroundToolSettings";
import { useOcrStore } from "../../../../stores/ocrStore";
import { pickOcrModel } from "../../../../utils/appToolModels";
import { OCR_SETUP_LEAD, ocrModelChoices } from "../../../../utils/mediaToolSettings";
import { OptionDropdown } from "../../../ui/OptionDropdown/OptionDropdown";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { SetupLine } from "./SetupLine";

/**
 * The OCR model the Read text from image tool reads with, under its tool row. It lists the downloaded OCR models and shows
 * the one the tool would use now. Nothing is shown until the Playground catalog is read.
 */
export function OcrBlock() {
  const models = useOcrStore((s) => s.models);
  const [savedId, saveModelId] = useSavedPreference(
    loadToolOcrModel,
    saveToolOcrModel,
    "the OCR model",
  );

  if (models === null) return null;
  const model = pickOcrModel(savedId, models);
  if (!model) return <SetupLine lead={OCR_SETUP_LEAD} />;

  return (
    <SettingsRowCard
      title="OCR model"
      help="The downloaded OCR model the tool reads with. Picking one here does not change the Playground's choice."
    >
      <OptionDropdown
        ariaLabel="OCR model"
        options={ocrModelChoices(models)}
        value={model.id}
        onChange={saveModelId}
      />
    </SettingsRowCard>
  );
}
