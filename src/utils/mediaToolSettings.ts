import type {
  ImageModel,
  ImageSize,
  OcrModel,
  SpeechModel,
  SpeechVoice,
  UpscaleModel,
} from "../types";
import {
  isEditToolModel,
  isImageToolModel,
  isOcrToolModel,
  isSpeechToolModel,
  isTranscribeToolModel,
  isUpscaleToolModel,
} from "./appToolModels";
import { LARGEST_PICTURE_SIDES, STEPS_MAX, STEPS_MIN } from "./pictureToolLimits";

/**
 * Pure choices for the media tools' settings in Settings > Tools: the installed models each tool can pick, the voices
 * of a speech model, and the words of the line a card shows when no model is installed. No state and no I/O here.
 */

/** One option of a media tool's dropdown: the id it saves and the name it shows. */
export interface MediaChoice {
  value: string;
  label: string;
}

/**
 * The start of the line a card shows when its tool is on but no model of its kind is downloaded. The tool cannot
 * run until one is; the link at the end opens the Playground models.
 */
export const IMAGE_SETUP_LEAD =
  "The tool is on but cannot run until a text to image model is downloaded. Download one from";
export const SPEECH_SETUP_LEAD =
  "The tool is on but cannot run until a text to speech model is downloaded. Download one from";
export const TRANSCRIBE_SETUP_LEAD =
  "The tool is on but cannot run until a speech to text model is downloaded. Download one from";
export const OCR_SETUP_LEAD =
  "The tool is on but cannot run until an OCR model is downloaded. Download one from";
export const EDIT_SETUP_LEAD =
  "The tool is on but cannot run until an image to image model is downloaded. Download one from";
export const UPSCALE_SETUP_LEAD =
  "The tool is on but cannot run until an upscaling model is downloaded. Download one from";
/** The link at the end of the setup line; it opens the Playground models page. */
export const PLAYGROUND_MODELS_LINK = "Models > Playground models";

/** The installed text to image models the tool can run, in catalog order. */
export function imageModelChoices(models: readonly ImageModel[]): MediaChoice[] {
  return models.filter(isImageToolModel).map((model) => ({ value: model.id, label: model.name }));
}

/** The installed image to image models the edit tool can run, in catalog order. */
export function editModelChoices(models: readonly ImageModel[]): MediaChoice[] {
  return models.filter(isEditToolModel).map((model) => ({ value: model.id, label: model.name }));
}

/** The installed upscaling models the upscale tool can run, in catalog order. */
export function upscaleModelChoices(models: readonly UpscaleModel[]): MediaChoice[] {
  return models.filter(isUpscaleToolModel).map((model) => ({ value: model.id, label: model.name }));
}

/** The installed text to speech models the tool can run, in catalog order. */
export function speechModelChoices(models: readonly SpeechModel[]): MediaChoice[] {
  return models.filter(isSpeechToolModel).map((model) => ({ value: model.id, label: model.name }));
}

/** The installed speech to text models the transcription tool can run, in catalog order. */
export function transcribeModelChoices(models: readonly SpeechModel[]): MediaChoice[] {
  return models
    .filter(isTranscribeToolModel)
    .map((model) => ({ value: model.id, label: model.name }));
}

/** The installed OCR models the reading tool can run, in catalog order. */
export function ocrModelChoices(models: readonly OcrModel[]): MediaChoice[] {
  return models.filter(isOcrToolModel).map((model) => ({ value: model.id, label: model.name }));
}

/** The voices of a speech model. The value is the voice id as text, for the dropdown; read it back with `Number`. */
export function voiceChoices(voices: readonly SpeechVoice[]): MediaChoice[] {
  return voices.map((voice) => ({ value: String(voice.id), label: voice.label }));
}

/** The value of the "model's own" choice in the steps and largest picture dropdowns. */
const MODEL_DEFAULT_CHOICE = "default";

/** The range of the steps slider. */
export const STEPS_SLIDER_RANGE = { min: STEPS_MIN, max: STEPS_MAX } as const;

/** Where the steps slider sits: the saved count, or the model's own count when none is saved. */
export function stepsSliderValue(saved: number | null, defaultSteps: number): number {
  return saved ?? defaultSteps;
}

/** What the steps slider saves: null at the model's own count, so a later model keeps its own default. */
export function savedStepsFromSlider(value: number, defaultSteps: number): number | null {
  return value === defaultSteps ? null : value;
}

/** The largest picture dropdown: the model's usual size first, then each square size Settings offers. */
export function largestPictureChoices(usual: ImageSize): MediaChoice[] {
  return [
    { value: MODEL_DEFAULT_CHOICE, label: `Model's usual size (${usual.width} × ${usual.height})` },
    ...LARGEST_PICTURE_SIDES.map((side) => ({
      value: String(side * side),
      label: `${side} × ${side}`,
    })),
  ];
}

/** The dropdown value of a saved number, or of null (the model's own choice). */
export function nullableChoice(value: number | null): string {
  return value === null ? MODEL_DEFAULT_CHOICE : String(value);
}

/** The number a dropdown value stands for, or null for the model's own choice. */
export function nullableFromChoice(value: string): number | null {
  return value === MODEL_DEFAULT_CHOICE ? null : Number(value);
}
