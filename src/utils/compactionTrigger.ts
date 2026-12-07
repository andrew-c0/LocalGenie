import type { Message, SystemPromptBlock, ToolDefinition } from "../types";
import { messagesBefore, shouldCompact } from "./compaction";
import { contextUsageOf, estimatedTokensOf, tokensOfChars } from "./contextUsage";

export interface CompactionTriggerInput {
  /** The compaction setting. Off means no summary is ever started by a send. */
  enabled: boolean;
  thresholdPercent: number;
  /** The conversation, with the new prompt already in it. */
  messages: Message[];
  /** The prompt about to be sent. It is the last message the usage is counted up to. */
  prompt: Message;
  /** The window the chat shows for the model, or null when it is not known. */
  windowTokens: number | null;
  /** Tokens every request sends besides the conversation (see `requestOverheadTokens`). Default 0. */
  overheadTokens?: number;
}

/** What a request sends with every conversation: the system prompt, the tool definitions and any extra text. */
export interface RequestOverhead {
  systemBlocks?: SystemPromptBlock[];
  tools?: ToolDefinition[];
  /** Text added to the request as its own message, such as the Dispatch notes. */
  extraText?: string | null;
}

/**
 * Estimated tokens of what a request sends besides the conversation. A text block counts its text. A file
 * block counts its size in bytes, since its contents are read only when the request is built. The tool
 * definitions count as the JSON they are sent as.
 */
export function requestOverheadTokens({
  systemBlocks = [],
  tools = [],
  extraText,
}: RequestOverhead): number {
  let chars = (extraText ?? "").length;
  for (const block of systemBlocks) {
    chars += block.kind === "text" ? block.text.length : (block.size ?? 0);
  }
  if (tools.length > 0) chars += JSON.stringify(tools).length;
  return tokensOfChars(chars);
}

/**
 * True when a send should summarise the conversation before its prompt. The context so far (the
 * messages before the prompt), the request's overhead and the prompt must reach the threshold share of the window.
 */
export function compactionDue({
  enabled,
  thresholdPercent,
  messages,
  prompt,
  windowTokens,
  overheadTokens = 0,
}: CompactionTriggerInput): boolean {
  if (!enabled || windowTokens === null) return false;
  return shouldCompact({
    usedTokens: contextUsageOf(messagesBefore(messages, prompt.id)).total + overheadTokens,
    newPromptTokens: estimatedTokensOf(prompt),
    windowTokens,
    thresholdPercent,
  });
}
