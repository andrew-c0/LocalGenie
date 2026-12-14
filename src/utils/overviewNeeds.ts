import type { Message } from "../types";
import type { AskCall } from "./askUser";
import type { ConversationEntry } from "./conversationEntries";
import { groupToolRuns } from "./toolRuns";

/** A question is answered in place from Overview only with at most this many answers. */
export const IN_PLACE_MAX_OPTIONS = 4;

/** Each answer offered in place is at most this many characters. Longer answers are opened in the conversation. */
export const IN_PLACE_MAX_CHARS = 32;

/**
 * The question a conversation is waiting on: its last item is an `ask_user` question with no reply after it. Null when
 * the conversation waits for something else (an approval) or its last item is not a question.
 */
export function pendingQuestionOf(messages: readonly Message[]): AskCall | null {
  const items = groupToolRuns(messages);
  const last = items[items.length - 1];
  return last?.kind === "question" ? last.ask : null;
}

/** True when the question's answers can be offered as buttons on Overview: few enough, and each one short. */
export function answerInPlaceOf(ask: AskCall): boolean {
  if (ask.options.length > IN_PLACE_MAX_OPTIONS) return false;
  return ask.options.every((option) => Array.from(option).length <= IN_PLACE_MAX_CHARS);
}

/** The conversations that wait on the user, in the order given (newest first from the entry helpers). */
export function waitingEntriesOf(entries: readonly ConversationEntry[]): ConversationEntry[] {
  return entries.filter((entry) => entry.status === "needs_you");
}
