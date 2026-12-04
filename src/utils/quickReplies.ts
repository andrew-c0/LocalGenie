import type { Message } from "../types";

/** One answer button under a question: its text, whether it is active, and whether it is the answer the user gave. */
export interface QuickReplyButton {
  text: string;
  disabled: boolean;
  chosen: boolean;
}

/**
 * The text of the first user message after the question with this id, trimmed, or null when no user message came
 * after it. That message is the user's reply: once it exists, the question is answered.
 */
export function userReplyAfter(messages: readonly Message[], questionId: string): string | null {
  const at = messages.findIndex((message) => message.id === questionId);
  if (at < 0) return null;
  const reply = messages.slice(at + 1).find((message) => message.role === "user");
  return reply ? reply.content.trim() : null;
}

/**
 * The answer buttons under a question. With no reply after it, they are active only when the conversation can take an
 * answer now (`canAnswer`). With a reply, they are all off, and the one whose text is the reply is marked as chosen.
 */
export function quickReplyButtons(
  options: readonly string[],
  reply: string | null,
  canAnswer: boolean,
): QuickReplyButton[] {
  return options.map((text) => ({
    text,
    chosen: reply !== null && text === reply,
    disabled: reply !== null || !canAnswer,
  }));
}
