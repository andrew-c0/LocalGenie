import { describe, expect, it } from "vitest";
import type { ChatSession, Message } from "../types";
import { replyStatsOfSessions } from "./replyStats";

const DAY = Date.UTC(2026, 11, 4);

function reply(overrides: Partial<Message> = {}): Message {
  return {
    id: "m1",
    role: "assistant",
    content: "hi",
    timestamp: DAY,
    modelId: "org/model",
    stats: { timeToFirstToken: 300, totalTime: 2000, tokenCount: 20, promptChars: 5 },
    compute: "gpu",
    ...overrides,
  };
}

function session(messages: Message[], kind: ChatSession["kind"] = "chat"): ChatSession {
  return {
    id: `s-${messages.length}`,
    title: "Chat",
    messages,
    messagesLoaded: true,
    messageCount: 0,
    hasFiles: false,
    latestReply: "",
    latestModelId: null,
    contextChars: 0,
    createdAt: DAY,
    updatedAt: DAY,
    pinned: false,
    kind,
  };
}

describe("replyStatsOfSessions", () => {
  it("maps a timed assistant reply to the stored row shape", () => {
    expect(replyStatsOfSessions([session([reply()])])).toEqual([
      {
        modelId: "org/model",
        isDispatch: false,
        createdAt: DAY,
        timeToFirstTokenMs: 300,
        totalTimeMs: 2000,
        tokenCount: 20,
        compute: "gpu",
      },
    ]);
  });

  it("marks the replies of a Dispatch session", () => {
    const [row] = replyStatsOfSessions([session([reply()], "dispatch")]);
    expect(row?.isDispatch).toBe(true);
  });

  it("leaves out user lines, replies without stats, and replies without a model or a time", () => {
    const messages = [
      reply({ id: "user", role: "user" }),
      reply({ id: "bare", stats: undefined }),
      reply({ id: "no-model", modelId: undefined }),
      reply({ id: "blank-model", modelId: "  " }),
      reply({
        id: "no-time",
        stats: { timeToFirstToken: 0, totalTime: 0, tokenCount: 5, promptChars: 1 },
      }),
      reply({
        id: "no-tokens",
        stats: { timeToFirstToken: 1, totalTime: 5, tokenCount: 0, promptChars: 1 },
      }),
    ];
    expect(replyStatsOfSessions([session(messages)])).toEqual([]);
  });

  it("keeps a zero first-token time as it is, since the figure reads it as absent", () => {
    const [row] = replyStatsOfSessions([
      session([
        reply({ stats: { timeToFirstToken: 0, totalTime: 1000, tokenCount: 4, promptChars: 1 } }),
      ]),
    ]);
    expect(row?.timeToFirstTokenMs).toBe(0);
  });

  it("reads no conversations as no replies", () => {
    expect(replyStatsOfSessions([])).toEqual([]);
  });
});
