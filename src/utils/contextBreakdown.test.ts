import { describe, expect, it } from "vitest";
import type { Message, SystemPromptBlock, ToolDefinition } from "../types";
import {
  buildContextBreakdown,
  chatContextBreakdown,
  chatContextBreakdownFrom,
  contextSplit,
  contextUsedLabel,
  conversationRows,
  percentOf,
  requestRows,
} from "./contextBreakdown";
import { contextUsageOf, tokensOfChars } from "./contextUsage";

function message(role: Message["role"], content: string): Message {
  return { id: `${role}-${content.length}`, role, content, timestamp: 0 };
}

function summary(content: string): Message {
  return {
    id: "summary",
    role: "assistant",
    content,
    timestamp: 0,
    kind: "system",
    systemType: "summary",
  };
}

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

describe("percentOf", () => {
  it("rounds to a whole percent and reads zero for an unknown window", () => {
    expect(percentOf(2048, 8192)).toBe(25);
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(5000, null)).toBe(0);
    expect(percentOf(5000, 0)).toBe(0);
  });
});

describe("buildContextBreakdown", () => {
  it("adds Free as the window minus the used rows, and never below zero", () => {
    const parts = [{ id: "messages" as const, label: "Messages", tokens: 300, detail: null }];
    const breakdown = buildContextBreakdown(1000, parts);
    expect(breakdown.usedTokens).toBe(300);
    expect(breakdown.percentUsed).toBe(30);
    expect(breakdown.rows[breakdown.rows.length - 1]).toEqual({
      id: "free",
      label: "Free",
      tokens: 700,
      detail: null,
    });

    const over = buildContextBreakdown(100, parts);
    expect(over.rows[over.rows.length - 1].tokens).toBe(0);
    expect(over.percentUsed).toBe(300);
  });

  it("leaves Free out and reads zero percent when the window is not known", () => {
    const parts = [{ id: "tools" as const, label: "Tools", tokens: 40, detail: null }];
    const breakdown = buildContextBreakdown(null, parts);
    expect(breakdown.rows.map((row) => row.id)).toEqual(["tools"]);
    expect(breakdown.percentUsed).toBe(0);
    expect(breakdown.windowTokens).toBeNull();
  });
});

describe("conversationRows", () => {
  it("splits the context usage into the messages and the files, which add up to the usage", () => {
    const messages = [message("user", "x".repeat(400)), message("assistant", "y".repeat(200))];
    const [messagesRow, filesRow] = conversationRows(messages);
    expect(messagesRow.id).toBe("messages");
    expect(filesRow.id).toBe("files");
    expect(messagesRow.tokens + filesRow.tokens).toBe(contextUsageOf(messages).total);
    expect(messagesRow.detail).toBeNull();
  });

  it("says the messages row includes the summary when the conversation has one", () => {
    const messages = [summary("s".repeat(400)), message("user", "hello")];
    const [messagesRow] = conversationRows(messages);
    expect(messagesRow.tokens).toBe(contextUsageOf(messages).total);
    expect(messagesRow.detail).toBe("incl. summary");
  });
});

describe("chatContextBreakdown", () => {
  it("lists the system prompt, the tools, the messages, the files and Free, in the order a request sends them", () => {
    const modelBlocks: SystemPromptBlock[] = [{ id: "a", kind: "text", text: "x".repeat(400) }];
    const breakdown = chatContextBreakdown({
      windowTokens: 8192,
      modelBlocks,
      tools: [tool("read_text_file")],
      messages: [message("user", "hi")],
    });
    expect(breakdown.rows.map((row) => row.id)).toEqual([
      "model",
      "tools",
      "messages",
      "files",
      "free",
    ]);
    expect(breakdown.rows[0].tokens).toBe(tokensOfChars(400));
    expect(breakdown.rows[0].label).toBe("System prompt");
    expect(breakdown.rows[1].detail).toBe("1 tool");
  });

  it("counts the system prompt's file blocks by their size, as the request overhead does", () => {
    const modelBlocks: SystemPromptBlock[] = [
      { id: "f", kind: "file", name: "rules.md", path: "C:/rules.md", size: 800 },
    ];
    const breakdown = chatContextBreakdown({
      windowTokens: null,
      modelBlocks,
      tools: [],
      messages: [],
    });
    expect(breakdown.rows[0].tokens).toBe(tokensOfChars(800));
  });
});

describe("contextSplit", () => {
  it("gives the text and the file shares of the window for the ring", () => {
    const breakdown = buildContextBreakdown(1000, [
      { id: "messages", label: "Messages", tokens: 200, detail: null },
      { id: "files", label: "Attached files", tokens: 100, detail: null },
    ]);
    expect(contextSplit(breakdown)).toEqual({ textPercent: 20, filePercent: 10 });
  });

  it("reads zero while the window is not known", () => {
    const breakdown = buildContextBreakdown(null, [
      { id: "files", label: "Attached files", tokens: 100, detail: null },
    ]);
    expect(contextSplit(breakdown)).toEqual({ textPercent: 0, filePercent: 0 });
  });
});

describe("contextUsedLabel", () => {
  it("names the used tokens of the window", () => {
    const breakdown = buildContextBreakdown(8192, [
      { id: "messages", label: "Messages", tokens: 2048, detail: null },
    ]);
    expect(contextUsedLabel(breakdown)).toBe("2,048 tokens of 8,192 used");
  });

  it("says the window is not known when it is not", () => {
    const breakdown = buildContextBreakdown(null, [
      { id: "messages", label: "Messages", tokens: 2048, detail: null },
    ]);
    expect(contextUsedLabel(breakdown)).toBe("2,048 tokens used (window not known)");
  });
});

describe("chatContextBreakdownFrom", () => {
  it("gives the same breakdown as chatContextBreakdown when the request rows are computed beforehand", () => {
    const modelBlocks: SystemPromptBlock[] = [{ id: "a", kind: "text", text: "x".repeat(400) }];
    const tools = [tool("read_text_file")];
    const messages = [message("user", "hi")];
    const request = requestRows(modelBlocks, tools, "System prompt");
    expect(chatContextBreakdownFrom(8192, request, messages)).toEqual(
      chatContextBreakdown({ windowTokens: 8192, modelBlocks, tools, messages }),
    );
  });
});
