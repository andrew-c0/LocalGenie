import { useSavedPreference } from "../../../../hooks/useSavedPreference";
import {
  loadToolUpscaleModel,
  saveToolUpscaleModel,
} from "../../../../services/playgroundToolSettings";
import { usePlaygroundStore } from "../../../../stores/playgroundStore";
import { pickUpscaleModel } from "../../../../utils/appToolModels";
import { UPSCALE_SETUP_LEAD, upscaleModelChoices } from "../../../../utils/mediaToolSettings";
import { OptionDropdown } from "../../../ui/OptionDropdown/OptionDropdown";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { SetupLine } from "./SetupLine";

/**
 * The upscaling model the Upscale image tool enlarges with, under its tool row. It lists the downloaded upscaling models
 * and shows the one the tool would use now. Nothing is shown until the Playground catalog is read.
 */
export function UpscaleModelBlock() {
  const models = usePlaygroundStore((s) => s.upscaleModels);
  const [savedId, saveModelId] = useSavedPreference(
    loadToolUpscaleModel,
    saveToolUpscaleModel,
    "the upscaling model",
  );

  if (models === null) return null;
  const model = pickUpscaleModel(savedId, models);
  if (!model) return <SetupLine lead={UPSCALE_SETUP_LEAD} />;

  return (
    <SettingsRowCard
      title="Upscale model"
      help="The downloaded upscaling model the tool enlarges with. Picking one here does not change the Playground's choice."
    >
      <OptionDropdown
        ariaLabel="Upscale model"
        options={upscaleModelChoices(models)}
        value={model.id}
        onChange={saveModelId}
      />
    </SettingsRowCard>
  );
}
