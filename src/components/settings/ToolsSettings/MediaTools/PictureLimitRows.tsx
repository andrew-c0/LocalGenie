import { useSavedPreference } from "../../../../hooks/useSavedPreference";
import {
  loadToolPictureMaxPixels,
  loadToolPictureSteps,
  type PictureTool,
  saveToolPictureMaxPixels,
  saveToolPictureSteps,
} from "../../../../services/playgroundToolSettings";
import type { ImageModel } from "../../../../types";
import {
  largestPictureChoices,
  nullableChoice,
  nullableFromChoice,
  STEPS_SLIDER_RANGE,
  savedStepsFromSlider,
  stepsSliderValue,
} from "../../../../utils/mediaToolSettings";
import { PICTURE_LIMIT_NOTE } from "../../../../utils/playgroundText";
import { CompactSlider } from "../../../ui/CompactSlider/CompactSlider";
import { OptionDropdown } from "../../../ui/OptionDropdown/OptionDropdown";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";

/** The saved steps and largest picture of each picture tool. Module-level, so each saved read stays stable. */
const LIMIT_PREFERENCES: Record<
  PictureTool,
  {
    loadSteps: () => Promise<number | null>;
    saveSteps: (steps: number | null) => Promise<void>;
    loadMaxPixels: () => Promise<number | null>;
    saveMaxPixels: (maxPixels: number | null) => Promise<void>;
  }
> = {
  generate: {
    loadSteps: () => loadToolPictureSteps("generate"),
    saveSteps: (steps) => saveToolPictureSteps("generate", steps),
    loadMaxPixels: () => loadToolPictureMaxPixels("generate"),
    saveMaxPixels: (maxPixels) => saveToolPictureMaxPixels("generate", maxPixels),
  },
  edit: {
    loadSteps: () => loadToolPictureSteps("edit"),
    saveSteps: (steps) => saveToolPictureSteps("edit", steps),
    loadMaxPixels: () => loadToolPictureMaxPixels("edit"),
    saveMaxPixels: (maxPixels) => saveToolPictureMaxPixels("edit", maxPixels),
  },
};

interface PictureLimitRowsProps {
  tool: PictureTool;
  /** The model the tool works with: its own steps and usual size are the defaults the choices name. */
  model: ImageModel;
}

/**
 * The steps and the largest picture a picture tool uses, under its model picker. A null choice is the model's own
 * value, so a tool that was never changed keeps the model's steps and usual size.
 */
export function PictureLimitRows({ tool, model }: PictureLimitRowsProps) {
  const prefs = LIMIT_PREFERENCES[tool];
  const [savedSteps, saveSteps] = useSavedPreference<number | null>(
    prefs.loadSteps,
    prefs.saveSteps,
    "the steps",
  );
  const [savedMaxPixels, saveMaxPixels] = useSavedPreference<number | null>(
    prefs.loadMaxPixels,
    prefs.saveMaxPixels,
    "the largest picture",
  );
  const defaultSteps = model.defaults.steps;

  return (
    <>
      <SettingsRowCard
        title="Steps"
        help="How many sampling steps a picture takes. More steps take longer and can refine the picture. A grey slider is at the model's own count, and follows it when you change the model."
      >
        <CompactSlider
          label="Steps"
          min={STEPS_SLIDER_RANGE.min}
          max={STEPS_SLIDER_RANGE.max}
          step={1}
          value={stepsSliderValue(savedSteps, defaultSteps)}
          format={String}
          muted={savedSteps === null}
          onChange={(value) => saveSteps(savedStepsFromSlider(value, defaultSteps))}
        />
      </SettingsRowCard>
      <SettingsRowCard
        title="Largest picture"
        help="Bigger pictures take much longer on the CPU. The model's requested shape is kept."
        message={PICTURE_LIMIT_NOTE}
        messageTone="neutral"
      >
        <OptionDropdown
          ariaLabel="Largest picture"
          options={largestPictureChoices(model.defaults)}
          value={nullableChoice(savedMaxPixels)}
          onChange={(value) => saveMaxPixels(nullableFromChoice(value))}
        />
      </SettingsRowCard>
    </>
  );
}
