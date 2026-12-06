import type { ImageSize, OcrMode } from "../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  OCR_TOOL_MODES,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "./appTools";
import { snapImageSize } from "./playground";
import { parseJsonObject } from "./toolRecords";

/** The arguments of `generate_image`, read from the model's JSON. Width and height are null when not given. */
export interface GenerateImageArgs {
  prompt: string;
  negativePrompt: string | null;
  width: number | null;
  height: number | null;
}

/**
 * The arguments of `edit_image`: the picture's path, trimmed (it is checked later), the change asked for, the negative
 * prompt when given, and the strength as the model sent it (null when left out). The strength is clamped where the
 * request is built.
 */
export interface EditImageArgs {
  path: string;
  prompt: string;
  negativePrompt: string | null;
  strength: number | null;
}

/** The arguments of `upscale_image`: the picture's path, trimmed (it is checked later). */
export interface UpscaleImageArgs {
  path: string;
}

/** The arguments of `speak_text`. */
export interface SpeakTextArgs {
  text: string;
}

/** The arguments of `transcribe_audio`: the path the model gave, trimmed. The path is checked later. */
export interface TranscribeArgs {
  path: string;
}

/**
 * The arguments of `read_text_from_image`: the picture's path, trimmed (it is checked later), and the reading mode the
 * model asked for, or null when it left it out.
 */
export interface ReadTextArgs {
  path: string;
  mode: OcrMode | null;
}

export type ParsedArgs<T> = { ok: true; value: T } | { ok: false; error: string };

/** A string argument, trimmed. Null when it is missing, not a string, or blank. */
function trimmedText(args: Record<string, unknown>, key: string): string | null {
  const value = args[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** A number argument as the model sent it. Null when it is missing or not a finite number, so the default applies. */
function numberArg(args: Record<string, unknown>, key: string): number | null {
  const value = args[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** A dimension argument as a whole number. Null when it is missing or not a finite number, so the default applies. */
function dimensionArg(args: Record<string, unknown>, key: string): number | null {
  const value = args[key];
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;
}

/** Reads the arguments of `generate_image`. A missing prompt is an error the model can read. */
export function parseGenerateArgs(raw: string): ParsedArgs<GenerateImageArgs> {
  const args = parseJsonObject(raw);
  const prompt = args ? trimmedText(args, "prompt") : null;
  if (!args || prompt === null) {
    return {
      ok: false,
      error: `Invalid arguments for ${GENERATE_IMAGE_TOOL}: expected a "prompt" text.`,
    };
  }
  return {
    ok: true,
    value: {
      prompt,
      negativePrompt: trimmedText(args, "negative_prompt"),
      width: dimensionArg(args, "width"),
      height: dimensionArg(args, "height"),
    },
  };
}

/**
 * Reads the arguments of `edit_image`. A missing path or prompt is an error the model can read; the negative prompt and
 * the strength are optional.
 */
export function parseEditArgs(raw: string): ParsedArgs<EditImageArgs> {
  const args = parseJsonObject(raw);
  const path = args ? trimmedText(args, "path") : null;
  const prompt = args ? trimmedText(args, "prompt") : null;
  if (!args || path === null || prompt === null) {
    return {
      ok: false,
      error: `Invalid arguments for ${EDIT_IMAGE_TOOL}: expected a "path" text and a "prompt" text.`,
    };
  }
  return {
    ok: true,
    value: {
      path,
      prompt,
      negativePrompt: trimmedText(args, "negative_prompt"),
      strength: numberArg(args, "strength"),
    },
  };
}

/** Reads the arguments of `upscale_image`. A missing path is an error the model can read. */
export function parseUpscaleArgs(raw: string): ParsedArgs<UpscaleImageArgs> {
  const args = parseJsonObject(raw);
  const path = args ? trimmedText(args, "path") : null;
  if (path === null) {
    return {
      ok: false,
      error: `Invalid arguments for ${UPSCALE_IMAGE_TOOL}: expected a "path" text.`,
    };
  }
  return { ok: true, value: { path } };
}

/** Reads the arguments of `speak_text`. A missing text is an error the model can read. */
export function parseSpeakArgs(raw: string): ParsedArgs<SpeakTextArgs> {
  const args = parseJsonObject(raw);
  const text = args ? trimmedText(args, "text") : null;
  if (text === null) {
    return {
      ok: false,
      error: `Invalid arguments for ${SPEAK_TEXT_TOOL}: expected a "text" text.`,
    };
  }
  return { ok: true, value: { text } };
}

/** Reads the arguments of `transcribe_audio`. A missing path is an error the model can read. */
export function parseTranscribeArgs(raw: string): ParsedArgs<TranscribeArgs> {
  const args = parseJsonObject(raw);
  const path = args ? trimmedText(args, "path") : null;
  if (path === null) {
    return {
      ok: false,
      error: `Invalid arguments for ${TRANSCRIBE_AUDIO_TOOL}: expected a "path" text.`,
    };
  }
  return { ok: true, value: { path } };
}

/** The reading modes as the error text lists them: `"text" or "table"`. */
const OCR_MODE_LIST = OCR_TOOL_MODES.map((mode) => `"${mode}"`).join(" or ");

/**
 * Reads the arguments of `read_text_from_image`. A missing path is an error the model can read. `mode` is optional; a
 * value that is not one of the reading modes is an error, so the model can fix it. A mode the picked model does not
 * offer is resolved later (see `resolveOcrMode`).
 */
export function parseReadTextArgs(raw: string): ParsedArgs<ReadTextArgs> {
  const invalid = (detail: string) => ({
    ok: false as const,
    error: `Invalid arguments for ${READ_TEXT_IMAGE_TOOL}: ${detail}`,
  });
  const args = parseJsonObject(raw);
  const path = args ? trimmedText(args, "path") : null;
  if (path === null) return invalid('expected a "path" text.');

  const rawMode = args?.mode;
  if (rawMode === undefined || rawMode === null) return { ok: true, value: { path, mode: null } };
  const mode = OCR_TOOL_MODES.find((known) => known === rawMode);
  if (mode === undefined) return invalid(`"mode" must be ${OCR_MODE_LIST}.`);
  return { ok: true, value: { path, mode } };
}

/** One requested dimension, snapped to a size the Playground accepts; the model's default when it is not given. */
function snappedDimension(requested: number | null, fallback: number): number {
  if (requested === null) return fallback;
  return snapImageSize(String(requested), fallback);
}

/**
 * The picture size a request asks for: each requested side snapped to a multiple of 8 within 64 to 2048 (the rule the
 * text to image panel uses), and the model's default for a side that is not given. The size limit of the settings is
 * applied when the request is built.
 */
export function requestedSizeFor(
  requested: Pick<GenerateImageArgs, "width" | "height">,
  defaults: ImageSize,
): ImageSize {
  return {
    width: snappedDimension(requested.width, defaults.width),
    height: snappedDimension(requested.height, defaults.height),
  };
}
