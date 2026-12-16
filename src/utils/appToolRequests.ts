import type {
  AttachmentKind,
  AttachmentRef,
  ImageGenerateRequest,
  ImageModel,
  ImageSize,
  OcrMode,
  OcrModel,
  SpeechModel,
  SpeechSynthesizeRequest,
  SpeechTranscribeRequest,
} from "../types";
import type { EditImageArgs, GenerateImageArgs } from "./appToolArgs";
import { requestedSizeFor } from "./appToolArgs";
import { capPictureSize, isOverLimit, pictureLimitOf, type SizeReduction } from "./imageSizeLimit";
import { clampStrength, DEFAULT_STRENGTH, EDIT_SIZE_STEP, editSizeFor } from "./imageToImage";
import { defaultOcrMode } from "./ocr";
import type { PictureToolLimits } from "./pictureToolLimits";
import { DEVICE_AUTO } from "./playground";
import { fileNameOf } from "./speech";

/** A seed of -1 asks the backend for a random one. */
export const RANDOM_SEED = -1;

/** An image job a picture tool builds: the request, and the size reduction it made (null when the size was kept). */
export interface PlannedImageRequest {
  request: ImageGenerateRequest;
  reduction: SizeReduction | null;
}

/**
 * The image job a `generate_image` call starts. The size is the requested one, reduced to the largest picture the
 * settings allow (the model's usual size when they set none), and never above the picture limit. Steps come from the
 * settings when set, else the model's default; CFG from the model's defaults; the
 * seed is random. The form's compute choice is sent unless it is auto. A negative prompt is sent only to a model that
 * takes one.
 */
export function buildImageToolRequest(
  jobId: string,
  model: Pick<ImageModel, "id" | "defaults" | "supportsNegativePrompt">,
  args: GenerateImageArgs,
  formDevice: string,
  limits: PictureToolLimits,
): PlannedImageRequest {
  const requested = requestedSizeFor(args, model.defaults);
  const limit = pictureLimitOf(model.defaults, limits.maxPixels);
  const size = capPictureSize(requested, limit);
  const request: ImageGenerateRequest = {
    jobId,
    modelId: model.id,
    prompt: args.prompt,
    width: size.width,
    height: size.height,
    steps: limits.steps ?? model.defaults.steps,
    cfgScale: model.defaults.cfgScale,
    seed: RANDOM_SEED,
  };
  if (model.supportsNegativePrompt && args.negativePrompt) {
    request.negativePrompt = args.negativePrompt;
  }
  if (formDevice !== DEVICE_AUTO) request.device = formDevice;
  const reduction = isOverLimit(requested, limit) ? { requested, limit: limit.size } : null;
  return { request, reduction };
}

/**
 * The image job an `edit_image` call starts: the text to image request for the picture's size (the Playground's
 * image to image size, from the input picture's own size and the model's native size, within the picture limit), with
 * the input picture. The largest picture the settings allow is applied on top, and the Playground's picture limit always
 * is. The strength is sent only to a re-draw (`init`) model, clamped to the Playground's range; an edit model ignores
 * it. The reduction is reported when the size is cut by the settings' limit.
 */
export function buildEditToolRequest(
  jobId: string,
  model: ImageModel,
  args: EditImageArgs,
  source: ImageSize,
  formDevice: string,
  limits: PictureToolLimits,
): PlannedImageRequest {
  const usual = editSizeFor(source, model.defaults);
  // The edit's own size is the limit's base, so with no Settings limit it is kept as the Playground made it.
  const limit = pictureLimitOf(usual, limits.maxPixels);
  const size = capPictureSize(usual, limit, EDIT_SIZE_STEP);
  const planned = buildImageToolRequest(
    jobId,
    model,
    { prompt: args.prompt, negativePrompt: args.negativePrompt, ...size },
    formDevice,
    limits,
  );
  // The edit size is already final, so the generate cap must not shrink it again.
  const request: ImageGenerateRequest = { ...planned.request, ...size, inputPath: args.path };
  if (model.imageInput === "init") {
    request.strength = clampStrength(args.strength ?? DEFAULT_STRENGTH);
  }
  const reduction = isOverLimit(usual, limit) ? { requested: usual, limit: limit.size } : null;
  return { request, reduction };
}

/** The speech job a `speak_text` call starts, with the voice and speed the settings give. */
export function buildSpeechToolRequest(
  jobId: string,
  model: SpeechModel,
  text: string,
  voiceId: number,
  speed: number,
): SpeechSynthesizeRequest {
  return { jobId, modelId: model.id, text, voiceId, speed };
}

/** The transcription job a `transcribe_audio` call starts, on the checked WAV file. */
export function buildTranscribeToolRequest(
  jobId: string,
  model: SpeechModel,
  audioPath: string,
): SpeechTranscribeRequest {
  return { jobId, modelId: model.id, audioPath };
}

/**
 * The reference to a file a tool made, for the conversation to show. It is kept on the tool row's record, not in its
 * attachments, so the model never receives it as a picture or a clip.
 */
export function outputRef(kind: AttachmentKind, path: string, id: string): AttachmentRef {
  return { id, kind, name: fileNameOf(path), size: 0, path };
}

/**
 * The reading mode an OCR call uses: the one the model asked for when the picked model offers it, else the model's
 * first mode (the same default the OCR tab opens with). A model that lists no mode reads as text.
 */
export function ocrToolMode(model: Pick<OcrModel, "modes">, requested: OcrMode | null): OcrMode {
  if (requested !== null && model.modes.some((mode) => mode.id === requested)) return requested;
  return defaultOcrMode(model) ?? "text";
}
