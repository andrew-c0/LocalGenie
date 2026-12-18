import type { ImageSize } from "../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "./appTools";
import { formatGigabytes } from "./format";
import type { SizeReduction } from "./imageSizeLimit";

/**
 * The texts the app tools give the model and the conversation: results, failures and notes. The model reads these
 * as text only, so they name the file and say what happened.
 */

/** How each app tool that needs a Playground model is named in its texts: its label, and the model it needs. */
const TOOL_TEXT_NAMES: Record<string, { label: string; modelKind: string }> = {
  [GENERATE_IMAGE_TOOL]: { label: "Generate image", modelKind: "text to image model" },
  [EDIT_IMAGE_TOOL]: { label: "Edit image", modelKind: "image to image model" },
  [UPSCALE_IMAGE_TOOL]: { label: "Upscale image", modelKind: "upscale model" },
  [SPEAK_TEXT_TOOL]: { label: "Speak text", modelKind: "text to speech model" },
  [TRANSCRIBE_AUDIO_TOOL]: { label: "Transcribe audio", modelKind: "speech to text model" },
  [READ_TEXT_IMAGE_TOOL]: { label: "Read text from image", modelKind: "OCR model" },
};

const MODELS_PAGE_PATH = "Models > Playground models";

export const NO_VOICE_TEXT = "The speech model lists no voices, so the text cannot be spoken.";

/** The text of a call to a tool the user has on, when no model of its kind is downloaded. */
export function noModelText(toolName: string): string {
  const names = TOOL_TEXT_NAMES[toolName];
  if (!names) return `The tool ${toolName} is on, but no model for it is downloaded.`;
  return `The ${names.label} tool is on, but no ${names.modelKind} is downloaded. Tell the user to download one in ${MODELS_PAGE_PATH}.`;
}

/**
 * The text of a call to a tool whose runtime is not installed. The backend's sentence names the runtime
 * ("stable-diffusion.cpp runtime is not installed"); the text says the tool is on and where to install it.
 */
export function runtimeMissingToolText(toolName: string, message: string): string {
  const label = TOOL_TEXT_NAMES[toolName]?.label ?? toolName;
  const reason = message.trim().replace(/\.$/, "");
  return `The ${label} tool is on, but ${reason}. Tell the user to install it in Settings > Runtimes.`;
}

/** A size as the texts show it: width × height. */
function sizeText(size: ImageSize): string {
  return `${size.width}×${size.height}`;
}

/**
 * The note a picture's result adds when its size was reduced to the limit (set in Settings, or the picture limit when
 * Settings gives none), with the size asked for. Empty when the size was kept.
 */
function sizeReductionNote(reduction: SizeReduction | null): string {
  if (reduction === null) return "";
  return ` (the requested ${sizeText(reduction.requested)} was above the ${sizeText(reduction.limit)} limit)`;
}

/** The result the model reads for a finished picture, with the size reduction when the settings reduced it. */
export function imageResultText(
  size: ImageSize,
  modelName: string,
  path: string,
  reduction: SizeReduction | null = null,
): string {
  return `Generated a ${sizeText(size)} image with ${modelName}${sizeReductionNote(reduction)}, saved as ${path}.`;
}

/** The result the model reads for finished speech. The length is left out when it is not known. */
export function speechResultText(seconds: number | null, path: string): string {
  if (seconds === null) return `Saved speech as ${path}.`;
  return `Saved ${Math.round(seconds)} seconds of speech as ${path}.`;
}

export function imageFailedText(message: string): string {
  return `Generating the image failed: ${message}`;
}

/**
 * The result the model reads for an edited picture: the input's file name, the new picture's size, and its file path.
 */
export function editResultText(
  fileName: string,
  size: ImageSize,
  path: string,
  reduction: SizeReduction | null = null,
): string {
  return `Edited ${fileName} into a ${sizeText(size)} image${sizeReductionNote(reduction)}, saved as ${path}.`;
}

export function editFailedText(message: string): string {
  return `Editing the image failed: ${message}`;
}

/**
 * The result the model reads for an upscaled picture: the input's file name, the new size when the job reported one
 * (else left out), and the file path.
 */
export function upscaleResultText(fileName: string, size: ImageSize | null, path: string): string {
  const sized = size === null ? "" : ` to ${size.width}×${size.height}`;
  return `Upscaled ${fileName}${sized}, saved as ${path}.`;
}

export function upscaleFailedText(message: string): string {
  return `Upscaling the image failed: ${message}`;
}

export function speechFailedText(message: string): string {
  return `Speaking the text failed: ${message}`;
}

/**
 * The result the model reads for a finished transcript: one line naming the file, then the words. The transcript is
 * cut to the result budget by the caller.
 */
export function transcriptResultText(fileName: string, transcript: string): string {
  return `Transcript of ${fileName}:\n${transcript}`;
}

/** The result the model reads when a file was transcribed but holds no speech. */
export function noSpeechFoundText(fileName: string): string {
  return `No speech was found in ${fileName}.`;
}

export function transcribeFailedText(message: string): string {
  return `Transcribing the audio failed: ${message}`;
}

/** The text when a job the wait gave up on (it hit its time limit) is stopped. */
export function timedOutText(minutes: number): string {
  return `The job did not finish within ${minutes} minutes, so it was stopped.`;
}

/** The text when the free memory is below what the job needs and the chat model cannot be freed. */
export function notEnoughMemoryText(
  modelName: string,
  neededBytes: number,
  freeBytes: number,
): string {
  return `Not enough free memory to run ${modelName}; about ${formatGigabytes(neededBytes)} needed, ${formatGigabytes(freeBytes)} free.`;
}

/** The phrases a job's error text uses when the job ran out of memory (stable-diffusion.cpp, sherpa-onnx, the OS). */
const OUT_OF_MEMORY_PATTERN =
  /weight capacity exceeded|out of memory|failed to allocate|not enough memory|bad_alloc|cannot allocate/i;

/** True when a job's error text says it ran out of memory. The free-memory figure can disagree with the job's own. */
export function isOutOfMemoryMessage(text: string): boolean {
  return OUT_OF_MEMORY_PATTERN.test(text);
}

/** The first sentence of a result when the job ran out of memory even with the chat model unloaded. */
export function outOfMemoryAfterUnloadText(modelName: string): string {
  return `There was not enough free memory to run ${modelName}, even with the chat model unloaded.`;
}

/** The first sentence of a result when the job ran out of memory and no chat model was loaded to free. */
export function outOfMemoryNoChatModelText(modelName: string): string {
  return `There was not enough free memory to run ${modelName}; no chat model was loaded to free.`;
}

/** The note added to a tool result when the chat model could not be loaded again after the job. */
export function restoreFailedNote(modelName: string, message: string): string {
  return `The chat model ${modelName} could not be reloaded (${message}). Load it again before the next message.`;
}

/**
 * True when a refused job start says the Playground's slot is taken by another job (a Playground job, or an image
 * job of another tool). The backend reports it in its own words, so this matches them.
 */
export function isSlotBusyMessage(message: string): boolean {
  return /already (being generated|running)/i.test(message);
}

/** True when a refused job start says its runtime is not installed. The backend's message names the runtime. */
export function isRuntimeMissingMessage(message: string): boolean {
  return /is not installed/i.test(message);
}

/**
 * The result the model reads for a picture's text (the tool's form; copy and save use `ocrCopyableText`): one line naming the file, then the text. The text is cut to the
 * result budget by the caller.
 */
export function ocrToolResultText(fileName: string, text: string): string {
  return `Text in ${fileName}:\n${text}`;
}

/** The result the model reads when a picture was read but holds no text. */
export function noTextFoundText(fileName: string): string {
  return `No text was found in ${fileName}.`;
}

export function ocrFailedText(message: string): string {
  return `Reading the text from the picture failed: ${message}`;
}
