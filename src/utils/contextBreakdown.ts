import type { Message, SystemPromptBlock, ToolDefinition } from "../types";
import { latestSummaryIndex } from "./compaction";
import { requestOverheadTokens } from "./compactionTrigger";
import { contextUsageOf } from "./contextUsage";
import { countLabel, formatWhole } from "./format";

/** The parts of a request's context, and Free: what the window has left. */
export type ContextRowId =
  "rules" | "model" | "tools" | "skills" | "memory" | "notes" | "messages" | "files" | "free";

/** One row of the breakdown. The tokens are estimates (4 characters per token). */
export interface ContextRow {
  id: ContextRowId;
  label: string;
  tokens: number;
  /** A count or note shown after the label, such as "14 tools". Null when there is none to show. */
  detail: string | null;
}

/** What fills a request's context: the parts a request sends, and the window they fill. */
export interface ContextBreakdownData {
  /** The window in tokens, or null when it is not known. Free is left out then. */
  windowTokens: number | null;
  /** Tokens of every row but Free. */
  usedTokens: number;
  /** The used tokens as a whole percent of the window. Zero when the window is not known. */
  percentUsed: number;
  /** The parts in the order a request sends them, then Free when the window is known. */
  rows: ContextRow[];
}

/** The two arcs of the context ring: the text share of the window, then the attached files' share. */
interface ContextSplit {
  textPercent: number;
  filePercent: number;
}

/** The whole percent of a window a count of tokens fills. Zero for a window that is not known. */
export function percentOf(tokens: number, windowTokens: number | null): number {
  return windowTokens !== null && windowTokens > 0 ? Math.round((tokens / windowTokens) * 100) : 0;
}

/**
 * Builds the breakdown from its parts, in the order given. Free is the window minus the parts, never below zero,
 * and only exists when the window is known. A part with no tokens still counts as a row; the view hides it.
 */
export function buildContextBreakdown(
  windowTokens: number | null,
  parts: ContextRow[],
): ContextBreakdownData {
  const usedTokens = parts.reduce((sum, row) => sum + row.tokens, 0);
  const rows =
    windowTokens === null
      ? parts
      : [
          ...parts,
          {
            id: "free" as const,
            label: "Free",
            tokens: Math.max(0, windowTokens - usedTokens),
            detail: null,
          },
        ];
  return {
    windowTokens,
    usedTokens,
    percentUsed: percentOf(usedTokens, windowTokens),
    rows,
  };
}

/**
 * The conversation's rows: the messages and the attached files, split as the context usage counts them. The messages
 * row includes the summary, when the conversation has one, because the summary is part of what the request sends.
 */
export function conversationRows(messages: Message[]): ContextRow[] {
  const usage = contextUsageOf(messages);
  const hasSummary = latestSummaryIndex(messages) >= 0;
  return [
    {
      id: "messages",
      label: "Messages",
      tokens: usage.total - usage.fileTokens,
      detail: hasSummary ? "incl. summary" : null,
    },
    {
      id: "files",
      label: "Attached files",
      tokens: usage.fileTokens,
      detail: null,
    },
  ];
}

/** The rows a request sends for a model's system prompt and its tools. Shared by every conversation. */
export function requestRows(
  modelBlocks: readonly SystemPromptBlock[],
  tools: readonly ToolDefinition[],
  modelLabel: string,
): ContextRow[] {
  return [
    {
      id: "model",
      label: modelLabel,
      tokens: requestOverheadTokens({ systemBlocks: [...modelBlocks] }),
      detail: null,
    },
    {
      id: "tools",
      label: "Tools",
      tokens: requestOverheadTokens({ tools: [...tools] }),
      detail: countLabel(tools.length, "tool", "tools"),
    },
  ];
}

/**
 * A chat's breakdown from its request rows (`requestRows`) and its messages. The request rows depend only on the model's
 * system blocks and tools, so a caller can keep them while those do not change and recompute only the messages.
 */
export function chatContextBreakdownFrom(
  windowTokens: number | null,
  request: readonly ContextRow[],
  messages: Message[],
): ContextBreakdownData {
  return buildContextBreakdown(windowTokens, [...request, ...conversationRows(messages)]);
}

/** A chat's breakdown: its system prompt, its tools, its messages and their files, and Free. */
export function chatContextBreakdown(input: {
  windowTokens: number | null;
  modelBlocks: readonly SystemPromptBlock[];
  tools: readonly ToolDefinition[];
  messages: Message[];
}): ContextBreakdownData {
  return chatContextBreakdownFrom(
    input.windowTokens,
    requestRows(input.modelBlocks, input.tools, "System prompt"),
    input.messages,
  );
}

/**
 * The ring's two arcs for a breakdown: the share of the window the text fills, and the share the attached files fill.
 * Both are zero while the window is not known.
 */
export function contextSplit(breakdown: ContextBreakdownData): ContextSplit {
  const { windowTokens, rows } = breakdown;
  if (windowTokens === null || windowTokens <= 0) return { textPercent: 0, filePercent: 0 };
  const fileTokens = rows.find((row) => row.id === "files")?.tokens ?? 0;
  const textTokens = breakdown.usedTokens - fileTokens;
  return {
    textPercent: (textTokens / windowTokens) * 100,
    filePercent: (fileTokens / windowTokens) * 100,
  };
}

/** The used tokens and the window in words, for a button's label: "1,200 of 8,192 tokens", or the used count alone. */
export function contextUsedLabel(breakdown: ContextBreakdownData): string {
  const used = `${formatWhole(breakdown.usedTokens)} tokens`;
  return breakdown.windowTokens === null
    ? `${used} used (window not known)`
    : `${used} of ${formatWhole(breakdown.windowTokens)} used`;
}
