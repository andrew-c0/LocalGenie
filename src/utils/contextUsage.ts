import type { Message } from "../types";
import { latestSummaryIndex } from "./compaction";
import { earlierReplyView } from "./earlierReply";
import { isSystemEvent } from "./systemEvents";

/** Rough characters-per-token ratio used to estimate how much of the window the chat fills. */
const CHARS_PER_TOKEN = 4;

/**
 * Tokens one sent reply adds to the context. The next request sends each earlier reply without its
 * thinking (see `earlierReplyView`), so the reported completion tokens lose the thinking's share of the
 * reply's characters, by proportion. A reply that keeps its thinking is not changed.
 */
function replyTokensOf(message: Message, completionTokens: number, strippedChars: number): number {
  if (strippedChars === 0 || message.content.length === 0) return completionTokens;
  const keptShare = 1 - strippedChars / message.content.length;
  return Math.round(completionTokens * keptShare);
}

/**
 * Tokens one sent message adds to the context. A reply with a reported usage counts its completion
 * tokens, less the thinking the next request leaves out; they already include any tool call it made.
 * Any other message is estimated from its text, plus the arguments of its tool calls (a tool row's text
 * is its result). A reply's estimate leaves out the thinking the request leaves out too.
 */
function sentTokensOf(message: Message): number {
  const argumentChars = (message.toolCalls ?? []).reduce(
    (sum, call) => sum + call.arguments.length,
    0,
  );
  if (message.role !== "assistant") {
    return Math.round((message.content.length + argumentChars) / CHARS_PER_TOKEN);
  }
  const { strippedChars } = earlierReplyView(message);
  if (message.usage) {
    return replyTokensOf(message, message.usage.completionTokens, strippedChars);
  }
  return Math.round((message.content.length - strippedChars + argumentChars) / CHARS_PER_TOKEN);
}

/** Estimated tokens for a count of characters, at the chat's ratio. */
export function tokensOfChars(chars: number): number {
  return Math.round(chars / CHARS_PER_TOKEN);
}

/**
 * Tokens that the text files of the sent messages add to the context. Estimated from the characters
 * each file sent, the same ratio as the message text. Refs saved before `chars` was kept fall back to
 * the file size in bytes, which is close for text.
 */
export function fileTokensOf(messages: Message[]): number {
  let chars = 0;
  for (const message of messages) {
    for (const file of message.attachments ?? []) {
      if (file.kind === "text") chars += file.chars ?? file.size;
    }
  }
  return tokensOfChars(chars);
}

/** Estimated tokens one message adds to the context: its text and the text of its files. */
export function estimatedTokensOf(message: Message): number {
  return tokensOfChars(message.content.length) + fileTokensOf([message]);
}

/** What the chat uses now: the total and the part from text files. The total is always an estimate. */
export interface ContextUsage {
  /** Tokens in the context, as sent with the next prompt. */
  total: number;
  /** The part of `total` from attached text files. Always an estimate, capped at `total`. */
  fileTokens: number;
}

/**
 * Context in use: everything the next request carries, from the newest summary on. The next request
 * comes after every message here, so each reply is an earlier reply: it counts its completion tokens
 * less the thinking share the request leaves out (see `replyTokensOf`). Every other message is estimated
 * from its text. The server's prompt count is not used: it only covers the tokens processed for that
 * request, and a reused KV cache leaves the earlier messages out, so it is far below the real context.
 *
 * With a summary, the context is the summary plus the messages after it. Messages before it are no
 * longer sent. System lines and error lines are not sent either, so they add nothing.
 */
export function contextUsageOf(messages: Message[]): ContextUsage {
  const summaryAt = latestSummaryIndex(messages);
  const summary = summaryAt >= 0 ? messages[summaryAt] : null;
  const sent = messages.slice(summaryAt + 1).filter((m) => !isSystemEvent(m) && !m.isError);

  let tokens = summary ? Math.round(summary.content.length / CHARS_PER_TOKEN) : 0;
  for (const message of sent) {
    tokens += sentTokensOf(message);
  }
  const fileTokens = fileTokensOf(sent);
  const total = tokens + fileTokens;

  return { total, fileTokens: Math.min(fileTokens, total) };
}
