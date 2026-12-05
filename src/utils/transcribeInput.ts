import { TRANSCRIBE_AUDIO_TOOL } from "./appTools";
import type { ToolState } from "./toolAccess";
import { hasExtension, type InputFileRule } from "./toolInputFile";

/**
 * Pure rules for the input of `transcribe_audio`: the WAV rule, the reference line that stands in for an audio file a
 * model cannot take, and when the tool is on. The shared file rules (paths, the conversation's files) are in
 * `toolInputFile.ts`.
 */

/** The text the model reads, and the user sees, when a file is not WAV audio and so cannot be transcribed. */
export const NOT_WAV_TEXT = "Only WAV audio can be transcribed.";

/** The not-WAV sentence for a path the model gave. */
export function notWavText(path: string): string {
  return `${NOT_WAV_TEXT} ${path.trim()} is not a .wav file.`;
}

/** The files `transcribe_audio` reads: WAV audio, which the conversation holds as audio. */
export const WAV_INPUT_RULE: InputFileRule = {
  kind: "audio",
  extensions: ["wav"],
  notAllowedText: notWavText,
};

/** True for a name or path that ends in `.wav`, in any letter case. */
export function isWavName(name: string): boolean {
  return hasExtension(name, WAV_INPUT_RULE.extensions);
}

/**
 * True when the transcription tool is switched on for a conversation: its state is On or Request approval, and the
 * conversation has it switched on. The composer and the send path both ask this before they let audio through.
 */
export function transcribeAvailable(state: ToolState, switchedOnHere: boolean): boolean {
  return state !== "off" && switchedOnHere;
}

/**
 * The line that stands in for an audio file a model cannot take. The model reads its name and full path, and what to
 * call with the path.
 */
export function audioReferenceLine(file: { name: string; path: string }): string {
  return `[Attached audio: ${file.name} at ${file.path}. Call ${TRANSCRIBE_AUDIO_TOOL} with this path to read it.]`;
}
