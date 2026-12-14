import { useSavedPreference } from "../../../../hooks/useSavedPreference";
import {
  loadToolEditModel,
  loadToolImageModel,
  saveToolEditModel,
  saveToolImageModel,
} from "../../../../services/playgroundToolSettings";
import { usePlaygroundStore } from "../../../../stores/playgroundStore";
import type { ImageModel } from "../../../../types";
import { pickEditModel, pickImageModel } from "../../../../utils/appToolModels";
import {
  EDIT_SETUP_LEAD,
  editModelChoices,
  IMAGE_SETUP_LEAD,
  imageModelChoices,
  type MediaChoice,
} from "../../../../utils/mediaToolSettings";
import { OptionDropdown } from "../../../ui/OptionDropdown/OptionDropdown";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { PictureLimitRows } from "./PictureLimitRows";
import { SetupLine } from "./SetupLine";

/** The two image tools that pick an installed image model under their tool row. */
export type ImageToolKind = "generate" | "edit";

interface ImageToolCopy {
  /** The preference's name in a toast. */
  prefName: string;
  label: string;
  help: string;
  setupLead: string;
  loadModel: () => Promise<string | null>;
  saveModel: (modelId: string) => Promise<void>;
  pick: (preferredId: string | null, models: readonly ImageModel[]) => ImageModel | null;
  choices: (models: readonly ImageModel[]) => MediaChoice[];
}

/** What each image tool's block says and reads. The functions are module-level, so the saved read stays stable. */
const IMAGE_TOOL_COPY: Record<ImageToolKind, ImageToolCopy> = {
  generate: {
    prefName: "the image model",
    label: "Image model",
    help: "The installed text to image model the tool draws with. Picking one here does not change the Playground's choice.",
    setupLead: IMAGE_SETUP_LEAD,
    loadModel: loadToolImageModel,
    saveModel: saveToolImageModel,
    pick: pickImageModel,
    choices: imageModelChoices,
  },
  edit: {
    prefName: "the image to image model",
    label: "Image to image model",
    help: "The installed image to image model the tool edits with. Picking one here does not change the Playground's choice.",
    setupLead: EDIT_SETUP_LEAD,
    loadModel: loadToolEditModel,
    saveModel: saveToolEditModel,
    pick: pickEditModel,
    choices: editModelChoices,
  },
};

interface ImageModelBlockProps {
  tool: ImageToolKind;
}

/**
 * The model an image tool works with, under its tool row, then the steps and largest picture it uses. It lists the
 * installed models that tool can run and shows the one it would use now. Nothing is shown until the Playground
 * catalog is read.
 */
export function ImageModelBlock({ tool }: ImageModelBlockProps) {
  const copy = IMAGE_TOOL_COPY[tool];
  const models = usePlaygroundStore((s) => s.models);
  const [savedId, saveModelId] = useSavedPreference(copy.loadModel, copy.saveModel, copy.prefName);

  if (models === null) return null;
  const model = copy.pick(savedId, models);
  if (!model) return <SetupLine lead={copy.setupLead} />;

  return (
    <>
      <SettingsRowCard title={copy.label} help={copy.help}>
        <OptionDropdown
          ariaLabel={copy.label}
          options={copy.choices(models)}
          value={model.id}
          onChange={saveModelId}
        />
      </SettingsRowCard>
      <PictureLimitRows tool={tool} model={model} />
    </>
  );
}
