import type { Message } from "../types";
import { parseThinking } from "./thinking";

/**
 * What an earlier reply carries into a later request. Its thinking is stripped and only its answer goes
 * out, unless the reply has neither an answer nor tool calls: then its text is kept whole, thinking
 * included, so the model still sees what it said. `historyFor` sends replies this way, and the context
 * ring counts the same text.
 */
export interface EarlierReplyView {
  /** The text the request carries for the reply. */
  content: string;
  /** Characters of thinking the request leaves out. Zero when the reply keeps its thinking. */
  strippedChars: number;
}

export function earlierReplyView(message: Message): EarlierReplyView {
  const parsed = parseThinking(message.content);
  const hasCalls = (message.toolCalls?.length ?? 0) > 0;
  if (!parsed.answer && !hasCalls) return { content: message.content, strippedChars: 0 };
  return { content: parsed.answer, strippedChars: parsed.thinking.length };
}
