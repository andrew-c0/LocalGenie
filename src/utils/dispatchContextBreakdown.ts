import type { AttachedSkill, Message, SystemPromptBlock, ToolDefinition } from "../types";
import { requestOverheadTokens } from "./compactionTrigger";
import {
  buildContextBreakdown,
  type ContextBreakdownData,
  type ContextRow,
  conversationRows,
  percentOf,
  requestRows,
} from "./contextBreakdown";
import { memoryTokens } from "./dispatchMemory";
import { dispatchPromptBlock, notesMessageText } from "./dispatchPrompt";
import { skillsTokens } from "./dispatchSkills";
import { countLabel, formatWhole } from "./format";

export type { ContextRow, ContextRowId } from "./contextBreakdown";
export { percentOf } from "./contextBreakdown";

/** What fills a Dispatch conversation's context: the parts a request sends, and the window they fill. */
export interface DispatchContextInput {
  /** The Dispatch window in tokens, or null when it is not known (Free is then left out). */
  windowTokens: number | null;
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
export function dispatchContextBreakdown(input: DispatchContextInput): ContextBreakdownData {
  const parts: ContextRow[] = [
    { id: "rules", label: "Dispatch rules", tokens: rulesTokens(), detail: null },
    ...requestRows(input.modelBlocks, input.tools, "Model system prompt"),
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
    ...conversationRows(input.messages),
  ];
  return buildContextBreakdown(input.windowTokens, parts);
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
  return `Dispatch rules, On tools and memory take about ${formatWhole(tokens)} tokens of this window.`;
}
