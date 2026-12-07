import type { AttachedSkill, Message, SystemPromptBlock, ToolDefinition } from "../types";
import { requestOverheadTokens } from "./compactionTrigger";
import { contextUsageOf } from "./contextUsage";
import { memoryTokens } from "./dispatchMemory";
import { dispatchPromptBlock, notesMessageText } from "./dispatchPrompt";
import { skillsTokens } from "./dispatchSkills";
import { countLabel, formatWhole } from "./format";

/** The parts of a Dispatch request's context, and Free: what the window has left. */
export type ContextRowId =
  | "rules"
  | "model"
  | "tools"
  | "skills"
  | "memory"
  | "notes"
  | "conversation"
  | "free";

/** One row of the breakdown. The tokens are estimates (4 characters per token). */
export interface ContextRow {
  id: ContextRowId;
  label: string;
  tokens: number;
  /** A count shown after the label, such as "14 tools". Null when there is none to show. */
  detail: string | null;
}

/** What fills a Dispatch conversation's context: the parts a request sends, and the window they fill. */
export interface DispatchContextInput {
  windowTokens: number;
  /** The model's own system blocks (its settings' system prompt), sent with every request. */
  modelBlocks: readonly SystemPromptBlock[];
  /** The tool definitions the conversation offers, the notes tool included. */
  tools: readonly ToolDefinition[];
  /** The skills the conversation attached. */
  skills: readonly AttachedSkill[];
  /** The memory entries the request sends (empty when memory is not used for the conversation). */
  memory: readonly string[];
  /** The conversation's notes text, as stored. */
  notes: string;
  /** The conversation's messages, from the newest summary on counts as the context does. */
  messages: Message[];
}

export interface DispatchContextBreakdown {
  windowTokens: number;
  /** Tokens of every row but Free. */
  usedTokens: number;
  /** The used tokens as a share of the window, rounded to a whole percent. */
  percentUsed: number;
  /** The parts in the order a request sends them, then Free. */
  rows: ContextRow[];
}

/** Estimated tokens of the Dispatch rules: the instruction block every request sends. */
export function rulesTokens(): number {
  return requestOverheadTokens({ systemBlocks: [dispatchPromptBlock()] });
}

/** Estimated tokens of the tool definitions a request offers, as the JSON they are sent as. */
export function toolsTokens(tools: readonly ToolDefinition[]): number {
  return requestOverheadTokens({ tools: [...tools] });
}

/**
 * The breakdown of a Dispatch conversation's context, row by row. Every row uses the estimator the send path uses
 * (the same pieces as `requestOverheadTokens`, `skillsTokens` and `contextUsageOf`), so the numbers agree with the
 * compaction trigger. Free is the window minus the rows, never below zero.
 */
export function dispatchContextBreakdown(input: DispatchContextInput): DispatchContextBreakdown {
  const parts: ContextRow[] = [
    { id: "rules", label: "Dispatch rules", tokens: rulesTokens(), detail: null },
    {
      id: "model",
      label: "Model system prompt",
      tokens: requestOverheadTokens({ systemBlocks: [...input.modelBlocks] }),
      detail: null,
    },
    {
      id: "tools",
      label: "Tools",
      tokens: toolsTokens(input.tools),
      detail: countLabel(input.tools.length, "tool", "tools"),
    },
    {
      id: "skills",
      label: "Skills",
      tokens: skillsTokens(input.skills),
      detail: countLabel(input.skills.length, "skill", "skills"),
    },
    {
      id: "memory",
      label: "Memory",
      tokens: memoryTokens(input.memory),
      detail: countLabel(input.memory.length, "entry", "entries"),
    },
    {
      id: "notes",
      label: "Notes",
      tokens: requestOverheadTokens({ extraText: notesMessageText(input.notes) }),
      detail: null,
    },
    {
      id: "conversation",
      label: "Conversation",
      tokens: contextUsageOf(input.messages).total,
      detail: null,
    },
  ];
  const usedTokens = parts.reduce((sum, row) => sum + row.tokens, 0);
  const free: ContextRow = {
    id: "free",
    label: "Free",
    tokens: Math.max(0, input.windowTokens - usedTokens),
    detail: null,
  };
  return {
    windowTokens: input.windowTokens,
    usedTokens,
    percentUsed: percentOf(usedTokens, input.windowTokens),
    rows: [...parts, free],
  };
}

/** The whole percent of a window a count of tokens fills. Zero for a window that is not known. */
export function percentOf(tokens: number, windowTokens: number): number {
  return windowTokens > 0 ? Math.round((tokens / windowTokens) * 100) : 0;
}

/**
 * The new-conversation line: what the rules, the tools and the picked skills take, and their share of the window
 * when it is known. Every figure is an estimate.
 */
export function fixedBudgetLine(tokens: number, windowTokens: number | null): string {
  const share =
    windowTokens !== null && windowTokens > 0
      ? ` (${percentOf(tokens, windowTokens)}% of the ${formatWhole(windowTokens)}-token window)`
      : "";
  return `Rules, tools, skills and memory take about ${formatWhole(tokens)} tokens${share}.`;
}

/**
 * The Settings line under the Dispatch context field: what the rules and the tools set On for Dispatch take, of the
 * window the field holds. An estimate.
 */
export function settingsBudgetLine(tokens: number): string {
  return `Dispatch rules, the tools set On for Dispatch and the memory take about ${formatWhole(tokens)} tokens of this window.`;
}
