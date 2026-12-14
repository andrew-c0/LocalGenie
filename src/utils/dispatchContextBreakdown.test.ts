import { describe, expect, it } from "vitest";
import type { AttachedSkill, Message, SystemPromptBlock, ToolDefinition } from "../types";
import { contextUsageOf, tokensOfChars } from "./contextUsage";
import {
  type DispatchContextInput,
  dispatchContextBreakdown,
  fixedBudgetLine,
  rulesTokens,
  settingsBudgetLine,
  toolsTokens,
} from "./dispatchContextBreakdown";
import { memoryTokens } from "./dispatchMemory";
import { DISPATCH_PROMPT_TEXT } from "./dispatchPrompt";
import { skillsTokens } from "./dispatchSkills";

function tool(name: string): ToolDefinition {
  return {
    type: "function",
    function: {
      name,
      description: "Does a thing.",
      parameters: { type: "object", properties: {} },
    },
  };
}

function message(role: Message["role"], content: string): Message {
  return { id: `${role}-${content.length}`, role, content, timestamp: 0 };
}

const SKILL: AttachedSkill = { name: "Notes", body: "Write the notes in short lines." };

function input(overrides: Partial<DispatchContextInput> = {}): DispatchContextInput {
  return {
    windowTokens: 8192,
    modelBlocks: [],
    tools: [],
    skills: [],
    memory: [],
    notes: "",
    messages: [],
    ...overrides,
  };
}

function rowOf(breakdown: ReturnType<typeof dispatchContextBreakdown>, id: string) {
  const row = breakdown.rows.find((item) => item.id === id);
  if (!row) throw new Error(`no row ${id}`);
  return row;
}

describe("the estimators", () => {
  it("counts the Dispatch rules at 4 characters per token", () => {
    expect(rulesTokens()).toBe(tokensOfChars(DISPATCH_PROMPT_TEXT.length));
  });

  it("counts the tool definitions as the JSON they are sent as", () => {
    const tools = [tool("read_text_file"), tool("fetch_url")];
    expect(toolsTokens(tools)).toBe(tokensOfChars(JSON.stringify(tools).length));
    expect(toolsTokens([])).toBe(0);
  });
});

describe("dispatchContextBreakdown", () => {
  it("lists the rows in the order a request sends them, then Free", () => {
    const breakdown = dispatchContextBreakdown(input());
    expect(breakdown.rows.map((row) => row.id)).toEqual([
      "rules",
      "model",
      "tools",
      "skills",
      "memory",
      "notes",
      "messages",
      "files",
      "free",
    ]);
  });

  it("counts the memory entries with the send path's estimator, and shows the memory row", () => {
    const memory = ["Lives in Lisbon", "Prefers short answers"];
    const breakdown = dispatchContextBreakdown(input({ memory }));
    expect(rowOf(breakdown, "memory").tokens).toBe(memoryTokens(memory));
    expect(rowOf(breakdown, "memory").detail).toBe("2 entries");
    expect(rowOf(breakdown, "memory").tokens).toBeGreaterThan(0);
  });

  it("counts the rules, the tools, the skills and the model's blocks with the send path's estimators", () => {
    const modelBlocks: SystemPromptBlock[] = [{ id: "a", kind: "text", text: "x".repeat(400) }];
    const tools = [tool("read_text_file")];
    const breakdown = dispatchContextBreakdown(input({ modelBlocks, tools, skills: [SKILL] }));
    expect(rowOf(breakdown, "rules").tokens).toBe(rulesTokens());
    expect(rowOf(breakdown, "model").tokens).toBe(100);
    expect(rowOf(breakdown, "tools").tokens).toBe(toolsTokens(tools));
    expect(rowOf(breakdown, "skills").tokens).toBe(skillsTokens([SKILL]));
  });

  it("counts the notes as the notes message, and none when there are no notes", () => {
    expect(rowOf(dispatchContextBreakdown(input()), "notes").tokens).toBe(0);
    const withNotes = dispatchContextBreakdown(input({ notes: "Step one is done." }));
    expect(rowOf(withNotes, "notes").tokens).toBeGreaterThan(0);
  });

  it("counts the messages and the files with the context usage, so the trigger and the rows agree", () => {
    const messages = [message("user", "x".repeat(800)), message("assistant", "y".repeat(400))];
    const breakdown = dispatchContextBreakdown(input({ messages }));
    const usage = contextUsageOf(messages);
    expect(rowOf(breakdown, "messages").tokens + rowOf(breakdown, "files").tokens).toBe(
      usage.total,
    );
    expect(rowOf(breakdown, "files").tokens).toBe(usage.fileTokens);
  });

  it("leaves Free out when the window is not known", () => {
    const breakdown = dispatchContextBreakdown(input({ windowTokens: null, tools: [tool("a")] }));
    expect(breakdown.rows.some((row) => row.id === "free")).toBe(false);
    expect(breakdown.percentUsed).toBe(0);
    expect(breakdown.windowTokens).toBeNull();
  });

  it("gives the tool and skill rows their counts as details", () => {
    const breakdown = dispatchContextBreakdown(
      input({ tools: [tool("a"), tool("b")], skills: [SKILL] }),
    );
    expect(rowOf(breakdown, "tools").detail).toBe("2 tools");
    expect(rowOf(breakdown, "skills").detail).toBe("1 skill");
  });

  it("makes Free the window minus the used rows, and the used tokens their sum", () => {
    const breakdown = dispatchContextBreakdown(input({ tools: [tool("a")] }));
    const used = breakdown.rows
      .filter((row) => row.id !== "free")
      .reduce((sum, row) => sum + row.tokens, 0);
    expect(breakdown.usedTokens).toBe(used);
    expect(rowOf(breakdown, "free").tokens).toBe(8192 - used);
  });

  it("never shows a negative Free when the rows fill more than the window", () => {
    const messages = [message("user", "x".repeat(40000))];
    const breakdown = dispatchContextBreakdown(input({ windowTokens: 8192, messages }));
    expect(rowOf(breakdown, "free").tokens).toBe(0);
    expect(breakdown.usedTokens).toBeGreaterThan(8192);
    expect(breakdown.percentUsed).toBeGreaterThan(100);
  });

  it("rounds the percent used to a whole percent of the window", () => {
    const messages = [message("user", "x".repeat(4 * 1024))];
    const breakdown = dispatchContextBreakdown(input({ windowTokens: 8192, messages }));
    expect(breakdown.percentUsed).toBe(Math.round((breakdown.usedTokens / 8192) * 100));
    expect(breakdown.windowTokens).toBe(8192);
  });
});

describe("fixedBudgetLine", () => {
  it("gives the tokens and their share of the window", () => {
    expect(fixedBudgetLine(2048, 8192)).toBe(
      "Rules, tools, skills and memory take about 2,048 tokens (25% of the 8,192-token window).",
    );
  });

  it("gives the tokens alone when the window is not known", () => {
    expect(fixedBudgetLine(2048, null)).toBe(
      "Rules, tools, skills and memory take about 2,048 tokens.",
    );
  });
});

describe("settingsBudgetLine", () => {
  it("names the rules, the On tools and the memory, with the estimate", () => {
    expect(settingsBudgetLine(1500)).toBe(
      "Dispatch rules, On tools and memory take about 1,500 tokens of this window.",
    );
  });
});
