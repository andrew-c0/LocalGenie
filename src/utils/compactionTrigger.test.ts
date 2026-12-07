import { describe, expect, it } from "vitest";
import type { Message, ToolDefinition } from "../types";
import { effectiveCompaction } from "./compactionSettings";
import { compactionDue, requestOverheadTokens } from "./compactionTrigger";

/** A message of `chars` characters. At four characters per token, it is `chars / 4` tokens. */
function text(id: string, chars: number, extra: Partial<Message> = {}): Message {
  return { id, role: "user", content: "x".repeat(chars), timestamp: 1, ...extra };
}

const prompt = text("p", 40);

describe("compactionDue", () => {
  it("is false when the setting is off, whatever the usage", () => {
    expect(
      compactionDue({
        enabled: false,
        thresholdPercent: 70,
        messages: [text("a", 4000), prompt],
        prompt,
        windowTokens: 1000,
      }),
    ).toBe(false);
  });

  it("is false when the window is not known", () => {
    expect(
      compactionDue({
        enabled: true,
        thresholdPercent: 70,
        messages: [text("a", 4000), prompt],
        prompt,
        windowTokens: null,
      }),
    ).toBe(false);
  });

  it("is true when the history plus the prompt reaches the threshold share of the window", () => {
    // History 680 tokens + prompt 10 tokens = 690, which is 69% of 1000: not yet.
    // Add 40 more characters of history (10 tokens): 700, which is 70%: due.
    const base = { enabled: true, thresholdPercent: 70, prompt, windowTokens: 1000 };
    expect(compactionDue({ ...base, messages: [text("a", 2720), prompt] })).toBe(false);
    expect(compactionDue({ ...base, messages: [text("a", 2760), prompt] })).toBe(true);
  });

  it("does not count the prompt twice: usage is taken from the messages before it", () => {
    // Without the prompt, history is 690 tokens; the prompt adds 10 tokens. 700 of 1000 is due.
    expect(
      compactionDue({
        enabled: true,
        thresholdPercent: 70,
        messages: [text("a", 2760), prompt],
        prompt,
        windowTokens: 1000,
      }),
    ).toBe(true);
  });

  it("counts the summary and the messages after it, not the messages it replaces", () => {
    const summary: Message = {
      id: "s",
      role: "system",
      kind: "system",
      systemType: "summary",
      content: "y".repeat(400),
      timestamp: 1,
      coversThroughId: "a",
    };
    // The old 4000 characters are covered, so only the 400-character summary (100 tokens) counts.
    expect(
      compactionDue({
        enabled: true,
        thresholdPercent: 70,
        messages: [text("a", 4000), summary, prompt],
        prompt,
        windowTokens: 1000,
      }),
    ).toBe(false);
  });

  it("follows the chat's own switch and threshold, resolved from the app setting", () => {
    // History 700 tokens + prompt 10 tokens: 71% of 1000. Due at 70%, not at 75%.
    const messages = [text("a", 2800), prompt];
    const due = (
      app: { enabled: boolean; thresholdPercent: number },
      overrides?: Parameters<typeof effectiveCompaction>[1],
    ) => {
      const settings = effectiveCompaction(app, overrides);
      return compactionDue({
        enabled: settings.enabled,
        thresholdPercent: settings.thresholdPercent,
        messages,
        prompt,
        windowTokens: 1000,
      });
    };
    const appOff = { enabled: false, thresholdPercent: 70 };
    const appOn = { enabled: true, thresholdPercent: 70 };
    expect(due(appOff)).toBe(false);
    expect(due(appOff, { compaction: true })).toBe(true);
    expect(due(appOn, { compaction: false })).toBe(false);
    expect(due(appOn, { compactionThreshold: 75 })).toBe(false);
    expect(due(appOn, { compactionThreshold: 50 })).toBe(true);
  });

  it("counts the tokens of attached text files in the prompt", () => {
    const file: Message = text("p", 40, {
      attachments: [{ id: "f", kind: "text", name: "f.md", size: 2760, chars: 2760 }],
    });
    // The prompt's file adds 690 tokens, so 690 + 10 + 0 reaches 70% of 1000 only with the file.
    expect(
      compactionDue({
        enabled: true,
        thresholdPercent: 70,
        messages: [text("a", 0), file],
        prompt: file,
        windowTokens: 1000,
      }),
    ).toBe(true);
  });

  it("counts the request overhead: it pushes a case over the threshold that was under without it", () => {
    // History 680 tokens + prompt 10 tokens = 690, 69% of 1000: not due. With 10 tokens of overhead: 700, due.
    const base = {
      enabled: true,
      thresholdPercent: 70,
      messages: [text("a", 2720), prompt],
      prompt,
      windowTokens: 1000,
    };
    expect(compactionDue(base)).toBe(false);
    expect(compactionDue({ ...base, overheadTokens: 10 })).toBe(true);
  });

  it("keeps the old result when the overhead is 0 or not given", () => {
    const base = {
      enabled: true,
      thresholdPercent: 70,
      messages: [text("a", 2760), prompt],
      prompt,
      windowTokens: 1000,
    };
    expect(compactionDue({ ...base, overheadTokens: 0 })).toBe(compactionDue(base));
    expect(compactionDue(base)).toBe(true);
  });
});

describe("requestOverheadTokens", () => {
  const tool: ToolDefinition = {
    type: "function",
    function: { name: "t", description: "d", parameters: {} },
  };

  it("is 0 for nothing sent with the conversation", () => {
    expect(requestOverheadTokens({})).toBe(0);
    expect(requestOverheadTokens({ systemBlocks: [], tools: [], extraText: null })).toBe(0);
  });

  it("counts text blocks at four characters per token", () => {
    expect(
      requestOverheadTokens({
        systemBlocks: [{ id: "a", kind: "text", text: "x".repeat(400) }],
      }),
    ).toBe(100);
  });

  it("counts a file block by its size, since its text is not read here", () => {
    expect(
      requestOverheadTokens({
        systemBlocks: [{ id: "f", kind: "file", path: "p", name: "skill.md", size: 800 }],
      }),
    ).toBe(200);
    expect(
      requestOverheadTokens({
        systemBlocks: [{ id: "f", kind: "file", path: "p", name: "skill.md" }],
      }),
    ).toBe(0);
  });

  it("counts the tool definitions as their JSON", () => {
    expect(requestOverheadTokens({ tools: [tool] })).toBe(
      Math.round(JSON.stringify([tool]).length / 4),
    );
  });

  it("counts the extra text, such as the notes message", () => {
    expect(requestOverheadTokens({ extraText: "n".repeat(120) })).toBe(30);
  });

  it("adds the parts together and rounds once", () => {
    // 10 characters of system text, 50 of extra text and the tool JSON, rounded once for the total.
    const chars = 10 + 50 + JSON.stringify([tool]).length;
    expect(
      requestOverheadTokens({
        systemBlocks: [{ id: "a", kind: "text", text: "x".repeat(10) }],
        tools: [tool],
        extraText: "y".repeat(50),
      }),
    ).toBe(Math.round(chars / 4));
  });
});
