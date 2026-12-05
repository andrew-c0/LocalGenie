import type { ImageModel, OcrModel, SpeechModel, SpeechVoice } from "../types";
import {
  isImageToolModel,
  isOcrToolModel,
  isSpeechToolModel,
  isTranscribeToolModel,
} from "./appToolModels";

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
/** The link at the end of the setup line; it opens the Playground models page. */
export const PLAYGROUND_MODELS_LINK = "Models > Playground models";

/** The installed text to image models the tool can run, in catalog order. */
export function imageModelChoices(models: readonly ImageModel[]): MediaChoice[] {
  return models.filter(isImageToolModel).map((model) => ({ value: model.id, label: model.name }));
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
