import type { ChatToolCall } from "../types";
import { cutChars } from "./dispatchTask";
import { parseJsonObject } from "./toolRecords";

/** The name of the tool a model calls to ask the user a question. It is an app tool, run by the app and never by the backend. */
export const ASK_USER = "ask_user";

/** The fewest and the most options an `ask_user` question offers. */
export const ASK_MIN_OPTIONS = 2;
export const ASK_MAX_OPTIONS = 10;

/** An option keeps this many characters. A longer one is cut. */
export const ASK_OPTION_MAX_CHARS = 80;

/** True for the `ask_user` tool, which ends the turn or the reply when it runs. */
export function isAskTool(name: string): boolean {
  return name === ASK_USER;
}

/** A question the model asked: its text and its options, trimmed and cut. */
export interface AskCall {
  question: string;
  options: string[];
}

export type AskParse = { ok: true; ask: AskCall } | { ok: false; error: string };

/**
 * The question of an `ask_user` call. Bad arguments are a failed result that says what is wrong, so the model can
 * call again. Options are trimmed and cut to ASK_OPTION_MAX_CHARS; an empty or repeated option is refused.
 */
export function parseAskCall(call: Pick<ChatToolCall, "arguments">): AskParse {
  const args = parseJsonObject(call.arguments);
  const invalid = (reason: string) => ({
    ok: false as const,
    error: `Invalid arguments for ${ASK_USER}: ${reason}`,
  });
  if (!args) return invalid('expected a "question" text and an "options" list.');
  const question = typeof args.question === "string" ? args.question.trim() : "";
  if (question === "") return invalid('the "question" text is missing or empty.');
  if (!Array.isArray(args.options)) return invalid('"options" must be a list of texts.');
  const count = args.options.length;
  if (count < ASK_MIN_OPTIONS || count > ASK_MAX_OPTIONS) {
    return invalid(
      `"options" needs ${ASK_MIN_OPTIONS} to ${ASK_MAX_OPTIONS} answers, got ${count}.`,
    );
  }
  if (!args.options.every((option) => typeof option === "string")) {
    return invalid("every option must be a text.");
  }
  const options = args.options.map((option) => cutChars(option, ASK_OPTION_MAX_CHARS));
  if (options.some((option) => option === "")) return invalid("an option is empty.");
  if (new Set(options).size !== options.length) return invalid("two options are the same.");
  return { ok: true, ask: { question, options } };
}

/** The result text of an `ask_user` call that ran. The turn or reply then ends; the model reads this only in its record. */
export const ASK_SENT_TEXT = "Asked the user. Their answer comes as the next message.";

/** The result of a call after an `ask_user` call in the same reply: it did not run, because the turn waits for the user. */
export const ASK_NOT_RUN_TEXT =
  "Not run: the turn waits for the user's answer to the question, so this call was not made.";
