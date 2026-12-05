import type { ImageModel, OcrModel, SpeechModel, SpeechVoice } from "../types";

/** A text to image model the tool can run: installed, and it takes no input picture. */
export function isImageToolModel(model: Pick<ImageModel, "downloaded" | "imageInput">): boolean {
  return model.downloaded && model.imageInput === "none";
}

/** A text to speech model the tool can run: installed, with built-in voices (not one that copies a reference clip). */
export function isSpeechToolModel(
  model: Pick<SpeechModel, "downloaded" | "kind" | "needsReference">,
): boolean {
  return model.downloaded && model.kind === "tts" && !model.needsReference;
}

/** A speech to text model the transcription tool can run: installed, and of the speech to text kind. */
export function isTranscribeToolModel(model: Pick<SpeechModel, "downloaded" | "kind">): boolean {
  return model.downloaded && model.kind === "stt";
}

/** An OCR model the reading tool can run: installed. */
export function isOcrToolModel(model: Pick<OcrModel, "downloaded">): boolean {
  return model.downloaded;
}

/** The preferred speech to text model when it is still installed, else the first installed one, else null. */
export function pickTranscribeModel(
  preferredId: string | null,
  models: readonly SpeechModel[],
): SpeechModel | null {
  const suitable = models.filter(isTranscribeToolModel);
  return suitable.find((model) => model.id === preferredId) ?? suitable[0] ?? null;
}

/** The preferred image model when it is still installed and suitable, else the first suitable one, else null. */
export function pickImageModel(
  preferredId: string | null,
  models: readonly ImageModel[],
): ImageModel | null {
  const suitable = models.filter(isImageToolModel);
  return suitable.find((model) => model.id === preferredId) ?? suitable[0] ?? null;
}

/** The preferred speech model when it is still installed and suitable, else the first suitable one, else null. */
export function pickSpeechModel(
  preferredId: string | null,
  models: readonly SpeechModel[],
): SpeechModel | null {
  const suitable = models.filter(isSpeechToolModel);
  return suitable.find((model) => model.id === preferredId) ?? suitable[0] ?? null;
}

/** The preferred OCR model when it is still installed, else the first installed one, else null. */
export function pickOcrModel(
  preferredId: string | null,
  models: readonly OcrModel[],
): OcrModel | null {
  const suitable = models.filter(isOcrToolModel);
  return suitable.find((model) => model.id === preferredId) ?? suitable[0] ?? null;
}

/** The preferred voice when the model has it, else the model's first voice, else null when it has none. */
export function pickVoiceId(
  preferred: number | null,
  voices: readonly SpeechVoice[],
): number | null {
  const match = voices.find((voice) => voice.id === preferred);
  return match?.id ?? voices[0]?.id ?? null;
}
