import type {
  AttachmentKind,
  AttachmentRef,
  ImageGenerateRequest,
  ImageModel,
  OcrMode,
  OcrModel,
  SpeechModel,
  SpeechSynthesizeRequest,
  SpeechTranscribeRequest,
} from "../types";
import type { GenerateImageArgs } from "./appToolArgs";
import { imageSizeFor } from "./appToolArgs";
import { defaultOcrMode } from "./ocr";
import { DEVICE_AUTO } from "./playground";
import { fileNameOf } from "./speech";

/** A seed of -1 asks the backend for a random one. */
export const RANDOM_SEED = -1;

/**
 * The image job a `generate_image` call starts. Steps and CFG come from the model's defaults and the seed is random.
 * The form's compute choice is sent unless it is auto. A negative prompt is sent only to a model that takes one.
 */
export function buildImageToolRequest(
  jobId: string,
  model: Pick<ImageModel, "id" | "defaults" | "supportsNegativePrompt">,
  args: GenerateImageArgs,
  formDevice: string,
): ImageGenerateRequest {
  const size = imageSizeFor(args, model.defaults);
  const request: ImageGenerateRequest = {
    jobId,
    modelId: model.id,
    prompt: args.prompt,
    width: size.width,
    height: size.height,
    steps: model.defaults.steps,
    cfgScale: model.defaults.cfgScale,
    seed: RANDOM_SEED,
  };
  if (model.supportsNegativePrompt && args.negativePrompt) {
    request.negativePrompt = args.negativePrompt;
  }
  if (formDevice !== DEVICE_AUTO) request.device = formDevice;
  return request;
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
