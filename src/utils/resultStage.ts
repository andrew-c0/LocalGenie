import type { ImageResult, InputImage } from "../types";
import type { ResultCopy } from "./playgroundText";

/**
 * The result to show for the picture on the form: the last result when it was made from that picture, else null.
 * A result for another picture stays in the store, but the stage does not show it.
 */
export function resultForInput(
  lastResult: ImageResult | null,
  input: InputImage | null,
): ImageResult | null {
  if (lastResult === null || input === null) return null;
  return lastResult.inputPath === input.path ? lastResult : null;
}

/** The result to show on text to image: the last result when it was made without an input picture, else null. */
export function textResultOf(lastResult: ImageResult | null): ImageResult | null {
  return lastResult !== null && lastResult.inputPath === null ? lastResult : null;
}

/**
 * The error a tool shows in its notice place for the result on the stage: a failed job's reason, a result that was not
 * saved, or the picture's load error. A cancelled job is not an error (the stage says so), so it gives null.
 */
export function resultErrorMessage(
  result: ImageResult | null,
  outputError: string | null,
  copy: ResultCopy,
): string | null {
  if (result === null) return null;
  if (result.status === "error") return result.error ?? copy.failedMessage;
  if (result.status === "cancelled") return null;
  if (result.path === null) return copy.notSavedMessage;
  return outputError;
}
