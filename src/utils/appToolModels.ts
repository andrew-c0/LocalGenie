import type { ImageModel, OcrModel, SpeechModel, SpeechVoice, UpscaleModel } from "../types";

/** The preferred model when it is one of the suitable ones, else the first suitable one, else null. */
function preferredOrFirst<T extends { id: string }>(
  preferredId: string | null,
  suitable: readonly T[],
): T | null {
  return suitable.find((model) => model.id === preferredId) ?? suitable[0] ?? null;
}

/** A text to image model the tool can run: installed, and it takes no input picture. */
export function isImageToolModel(model: Pick<ImageModel, "downloaded" | "imageInput">): boolean {
  return model.downloaded && model.imageInput === "none";
}

/** An image to image model the edit tool can run: installed, and it takes an input picture (re-draw or edit). */
export function isEditToolModel(model: Pick<ImageModel, "downloaded" | "imageInput">): boolean {
  return model.downloaded && model.imageInput !== "none";
}

/** An upscaling model the upscale tool can run: installed. */
export function isUpscaleToolModel(model: Pick<UpscaleModel, "downloaded">): boolean {
  return model.downloaded;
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
  return preferredOrFirst(preferredId, models.filter(isTranscribeToolModel));
}

/** The preferred image model when it is still installed and suitable, else the first suitable one, else null. */
export function pickImageModel(
  preferredId: string | null,
  models: readonly ImageModel[],
): ImageModel | null {
  return preferredOrFirst(preferredId, models.filter(isImageToolModel));
}

/** The preferred image to image model when it is still installed and suitable, else the first suitable one, else null. */
export function pickEditModel(
  preferredId: string | null,
  models: readonly ImageModel[],
): ImageModel | null {
  return preferredOrFirst(preferredId, models.filter(isEditToolModel));
}

/** The preferred upscaling model when it is still installed, else the first installed one, else null. */
export function pickUpscaleModel(
  preferredId: string | null,
  models: readonly UpscaleModel[],
): UpscaleModel | null {
  return preferredOrFirst(preferredId, models.filter(isUpscaleToolModel));
}

/** The preferred speech model when it is still installed and suitable, else the first suitable one, else null. */
export function pickSpeechModel(
  preferredId: string | null,
  models: readonly SpeechModel[],
): SpeechModel | null {
  return preferredOrFirst(preferredId, models.filter(isSpeechToolModel));
}

/** The preferred OCR model when it is still installed, else the first installed one, else null. */
export function pickOcrModel(
  preferredId: string | null,
  models: readonly OcrModel[],
): OcrModel | null {
  return preferredOrFirst(preferredId, models.filter(isOcrToolModel));
}

/** The preferred voice when the model has it, else the model's first voice, else null when it has none. */
export function pickVoiceId(
  preferred: number | null,
  voices: readonly SpeechVoice[],
): number | null {
  const match = voices.find((voice) => voice.id === preferred);
  return match?.id ?? voices[0]?.id ?? null;
}
