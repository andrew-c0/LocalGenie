import {
  parseEditArgs,
  parseGenerateArgs,
  parseReadTextArgs,
  parseSpeakArgs,
  parseTranscribeArgs,
  parseUpscaleArgs,
} from "./appToolArgs";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "./appTools";
import { fileNameOf } from "./speech";

/**
 * The short lines a running tool call shows in its tool-run card: its arguments before the job starts, the picture
 * summary once the size and steps are final, the elapsed time and the job's latest message.
 */

/** The longest a prompt or text is in a summary line, in characters. */
const SUMMARY_TEXT_CHARS = 60;

/** A text as one line, cut to `max` characters with an ellipsis when it is longer. */
export function shortText(text: string, max: number = SUMMARY_TEXT_CHARS): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/**
 * The summary a call shows while it starts: the prompt or text it works on, or the file name it reads. A tool with
 * no such argument has an empty summary. Arguments that do not parse give an empty summary too.
 */
export function initialRunSummary(toolName: string, rawArgs: string): string {
  switch (toolName) {
    case GENERATE_IMAGE_TOOL: {
      const parsed = parseGenerateArgs(rawArgs);
      return parsed.ok ? shortText(parsed.value.prompt) : "";
    }
    case EDIT_IMAGE_TOOL: {
      const parsed = parseEditArgs(rawArgs);
      return parsed.ok ? fileNameOf(parsed.value.path) : "";
    }
    case UPSCALE_IMAGE_TOOL: {
      const parsed = parseUpscaleArgs(rawArgs);
      return parsed.ok ? fileNameOf(parsed.value.path) : "";
    }
    case TRANSCRIBE_AUDIO_TOOL: {
      const parsed = parseTranscribeArgs(rawArgs);
      return parsed.ok ? fileNameOf(parsed.value.path) : "";
    }
    case READ_TEXT_IMAGE_TOOL: {
      const parsed = parseReadTextArgs(rawArgs);
      return parsed.ok ? fileNameOf(parsed.value.path) : "";
    }
    case SPEAK_TEXT_TOOL: {
      const parsed = parseSpeakArgs(rawArgs);
      return parsed.ok ? shortText(parsed.value.text) : "";
    }
    default:
      return "";
  }
}

/** The summary of a picture job once its size and steps are final: model · W × H · N steps · the prompt. */
export function imageRunSummary(run: {
  modelName: string;
  width: number;
  height: number;
  steps: number;
  prompt: string;
}): string {
  const stepsText = `${run.steps} ${run.steps === 1 ? "step" : "steps"}`;
  return [run.modelName, `${run.width} × ${run.height}`, stepsText, shortText(run.prompt)]
    .filter((part) => part !== "")
    .join(" · ");
}

/** An elapsed time as mm:ss, with the minutes padded to two digits. Unlike `formatElapsedClock`, which is m:ss. */
export function formatElapsedPaddedClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = String(Math.floor(total / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}
