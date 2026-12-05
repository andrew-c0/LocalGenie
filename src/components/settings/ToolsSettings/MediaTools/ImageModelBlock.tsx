import { useSavedPreference } from "../../../../hooks/useSavedPreference";
import {
  loadToolImageModel,
  saveToolImageModel,
} from "../../../../services/playgroundToolSettings";
import { usePlaygroundStore } from "../../../../stores/playgroundStore";
import { pickImageModel } from "../../../../utils/appToolModels";
import { IMAGE_SETUP_LEAD, imageModelChoices } from "../../../../utils/mediaToolSettings";
import { OptionDropdown } from "../../../ui/OptionDropdown/OptionDropdown";
import { SettingRow } from "../../../ui/SettingRow/SettingRow";
import { SetupLine } from "./SetupLine";

/**
 * The model the Generate image tool draws with, under its card. It lists the installed text to image models and
 * shows the one the tool would use now. Nothing is shown until the Playground catalog is read.
 */
export function ImageModelBlock() {
  const models = usePlaygroundStore((s) => s.models);
  const [savedId, saveModelId] = useSavedPreference(
    loadToolImageModel,
    saveToolImageModel,
    "the image model",
  );

  if (models === null) return null;
  const model = pickImageModel(savedId, models);
  if (!model) return <SetupLine lead={IMAGE_SETUP_LEAD} />;

  return (
    <SettingRow
      label="Image model"
      help="The installed text to image model the tool draws with. Picking one here does not change the Playground's choice."
    >
      <OptionDropdown
        ariaLabel="Image model"
        options={imageModelChoices(models)}
        value={model.id}
        onChange={saveModelId}
      />
    </SettingRow>
  );
}
