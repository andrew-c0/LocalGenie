import { describe, expect, it } from "vitest";
import type { Message } from "../types";
import { contextUsageOf, fileTokensOf } from "./contextUsage";

function message(attachments: Message["attachments"]): Message {
  return { id: "m", role: "user", content: "hi", timestamp: 1, attachments };
}

describe("fileTokensOf", () => {
  it("is zero when no message has a text file", () => {
    expect(fileTokensOf([message(undefined)])).toBe(0);
    expect(fileTokensOf([message([{ id: "a", kind: "image", name: "a.png", size: 400 }])])).toBe(0);
  });

  it("adds the characters of every text file, at four per token", () => {
    const messages = [
      message([{ id: "a", kind: "text", name: "a.md", size: 100, chars: 400 }]),
      message([{ id: "b", kind: "text", name: "b.md", size: 40, chars: 120 }]),
    ];
    expect(fileTokensOf(messages)).toBe(130);
  });

  it("falls back to the file size for refs saved without a char count", () => {
    const messages = [message([{ id: "a", kind: "text", name: "a.md", size: 200 }])];
    expect(fileTokensOf(messages)).toBe(50);
  });
});

describe("contextUsageOf", () => {
  const reply = (id: string, usage?: Message["usage"], content = "answer"): Message => ({
    id,
    role: "assistant",
    content,
    timestamp: 2,
    usage,
  });
  const user = (id: string, chars: number): Message => ({
    id,
    role: "user",
    content: "x".repeat(chars),
    timestamp: 1,
  });

  it("estimates everything when no reply reported its counts", () => {
    expect(contextUsageOf([message(undefined)])).toEqual({ total: 1, fileTokens: 0 });
  });

  it("counts a reply by its completion tokens and a prompt by its text", () => {
    const messages = [user("u1", 400), reply("r1", { promptTokens: 100, completionTokens: 50 })];
    // 400 characters at four per token, plus the reply's 50. The prompt count is not added.
    expect(contextUsageOf(messages).total).toBe(150);
  });

  it("adds every message, not just the last reply (the server prompt count covers new tokens only)", () => {
    const messages = [
      user("u1", 400),
      reply("r1", { promptTokens: 100, completionTokens: 300 }),
      user("u2", 40),
      reply("r2", { promptTokens: 20, completionTokens: 300 }),
    ];
    expect(contextUsageOf(messages).total).toBe(100 + 300 + 10 + 300);
  });

  it("estimates a reply that has no counts from its text", () => {
    expect(contextUsageOf([reply("r1", undefined, "y".repeat(80))]).total).toBe(20);
  });

  it("does not count an error line, which is not sent", () => {
    const error: Message = {
      id: "e1",
      role: "assistant",
      content: "x".repeat(400),
      timestamp: 2,
      isError: true,
    };
    expect(contextUsageOf([user("u1", 40), error]).total).toBe(10);
  });

  describe("with a summary", () => {
    const summary = (content: string): Message => ({
      id: "s",
      role: "system",
      kind: "system",
      systemType: "summary",
      content,
      timestamp: 1,
      coversThroughId: "r1",
    });

    it("leaves out the messages before the summary and counts the summary text", () => {
      const messages = [
        message(undefined),
        reply("r1", { promptTokens: 9000, completionTokens: 500 }),
        summary("x".repeat(400)),
        user("u2", 40),
      ];
      // 400 + 40 characters at four per token.
      expect(contextUsageOf(messages)).toEqual({ total: 110, fileTokens: 0 });
    });

    it("adds replies after the summary by their completion tokens", () => {
      const messages = [
        reply("r1", { promptTokens: 9000, completionTokens: 500 }),
        summary("x".repeat(400)),
        user("u2", 40),
        reply("r2", { promptTokens: 300, completionTokens: 20 }),
      ];
      expect(contextUsageOf(messages).total).toBe(100 + 10 + 20);
    });

    it("does not count files sent before the summary", () => {
      const messages = [
        {
          id: "u1",
          role: "user" as const,
          content: "",
          timestamp: 1,
          attachments: [{ id: "a", kind: "text" as const, name: "a.md", size: 4000, chars: 4000 }],
        },
        summary("x".repeat(40)),
        user("u2", 40),
      ];
      expect(contextUsageOf(messages)).toEqual({ total: 20, fileTokens: 0 });
    });
  });

  it("caps the file share at the total", () => {
    const messages = [
      {
        id: "u1",
        role: "user" as const,
        content: "",
        timestamp: 1,
        attachments: [{ id: "a", kind: "text" as const, name: "a.md", size: 4000, chars: 4000 }],
      },
    ];
    const usage = contextUsageOf(messages);
    expect(usage.fileTokens).toBe(usage.total);
  });

  describe("thinking in earlier replies", () => {
    // 600 characters of thinking (inside the tags) and 185 of answer: 800 characters in all.
    const longThinking = `<think>${"t".repeat(600)}</think>${"a".repeat(185)}`;

    it("counts a reply with a long think block less than its completion tokens", () => {
      // The next request sends only the 185-character answer, so a quarter of the reply is kept.
      const messages = [
        user("u1", 40),
        reply("r1", { promptTokens: 50, completionTokens: 400 }, longThinking),
      ];
      expect(contextUsageOf(messages).total).toBe(10 + 100);
    });

    it("counts a reply with a long think block by its text when it has no counts", () => {
      // 800 characters less 600 of thinking, at four per token.
      expect(contextUsageOf([reply("r1", undefined, longThinking)]).total).toBe(50);
    });

    it("counts a reply with tool calls without the thinking of its empty answer", () => {
      // The request sends the reply with empty text, so only the 15 characters outside the think block remain.
      const toolReply: Message = {
        id: "r1",
        role: "assistant",
        content: `<think>${"t".repeat(85)}</think>`,
        timestamp: 2,
        usage: { promptTokens: 10, completionTokens: 40 },
        toolCalls: [{ id: "c1", name: "read_text_file", arguments: "y".repeat(400) }],
      };
      expect(contextUsageOf([toolReply]).total).toBe(6);
    });

    it("keeps the thinking of a reply with no answer and no calls, since its text is sent whole", () => {
      const thinkingOnly = `<think>${"t".repeat(200)}</think>`;
      expect(
        contextUsageOf([reply("r1", { promptTokens: 10, completionTokens: 80 }, thinkingOnly)])
          .total,
      ).toBe(80);
    });

    it("leaves a reply without thinking unchanged", () => {
      const messages = [reply("r1", { promptTokens: 10, completionTokens: 300 }, "plain answer")];
      expect(contextUsageOf(messages).total).toBe(300);
    });

    it("counts a reply's thinking share as stripped after a summary too", () => {
      const messages = [
        {
          id: "s",
          role: "system" as const,
          kind: "system" as const,
          systemType: "summary" as const,
          content: "x".repeat(40),
          timestamp: 1,
          coversThroughId: "r0",
        },
        reply("r1", { promptTokens: 10, completionTokens: 400 }, longThinking),
      ];
      expect(contextUsageOf(messages).total).toBe(10 + 100);
    });
  });

  describe("tool calls and results", () => {
    const call = (id: string, args: string) => ({ id, name: "read_text_file", arguments: args });

    it("counts a tool result's text", () => {
      const result: Message = {
        id: "t1",
        role: "tool",
        kind: "tool",
        content: "z".repeat(120),
        timestamp: 2,
      };
      expect(contextUsageOf([result]).total).toBe(30);
    });

    it("counts a tool result's text, not the image it carries (no image estimate exists)", () => {
      const result: Message = {
        id: "t1",
        role: "tool",
        kind: "tool",
        content: "z".repeat(120),
        timestamp: 2,
        attachments: [{ id: "ref", kind: "image", name: "a.png", size: 0, path: "C:\\a.png" }],
      };
      expect(contextUsageOf([result])).toEqual({ total: 30, fileTokens: 0 });
    });

    it("counts the arguments of a reply's calls when the reply has no reported counts", () => {
      const reply: Message = {
        id: "r1",
        role: "assistant",
        content: "x".repeat(40),
        timestamp: 2,
        toolCalls: [call("c1", "y".repeat(40)), call("c2", "y".repeat(40))],
      };
      // 40 characters of text and 80 of arguments, at four per token.
      expect(contextUsageOf([reply]).total).toBe(30);
    });

    it("does not count call arguments twice when the reply reported its completion tokens", () => {
      const reply: Message = {
        id: "r1",
        role: "assistant",
        content: "",
        timestamp: 2,
        usage: { promptTokens: 10, completionTokens: 50 },
        toolCalls: [call("c1", "y".repeat(400))],
      };
      expect(contextUsageOf([reply]).total).toBe(50);
    });
  });
});
