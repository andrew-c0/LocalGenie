import type { Message } from "../types";
import { errorMessage } from "../utils/errorMessage";
import {
  conversationFilePath,
  type InputFileRule,
  inputTypeProblem,
  PICTURE_INPUT_RULE,
} from "../utils/toolInputFile";
import { checkToolInputFile } from "./tools";

/** The file a tool reads, or the reason the model is told instead. */
export type InputFileCheck = { ok: true; path: string } | { ok: false; error: string };

/**
 * The file a tool reads, checked in this order: its type must be one the rule allows; a path that is a file of the
 * same kind in the conversation is accepted under its stored path; any other path must be inside the folders the
 * user allowed, which the backend checks. Never rejects.
 */
export async function checkInputFile(
  path: string,
  messages: readonly Message[],
  rule: InputFileRule,
): Promise<InputFileCheck> {
  const problem = inputTypeProblem(path, rule);
  if (problem !== null) return { ok: false, error: problem };
  const known = conversationFilePath(path, messages, rule.kind);
  if (known !== null) return { ok: true, path: known };
  try {
    return { ok: true, path: await checkToolInputFile(path.trim()) };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

/**
 * The picture a picture tool reads: a PNG or JPG in the conversation or an allowed folder. `read_text_from_image` uses
 * the default rule; the edit and upscale tools pass their own rule, for the wording of a refusal.
 */
export function checkPictureInput(
  path: string,
  messages: readonly Message[],
  rule: InputFileRule = PICTURE_INPUT_RULE,
): Promise<InputFileCheck> {
  return checkInputFile(path, messages, rule);
}
