import { describe, expect, it } from "vitest";
import type { ChatToolCall, Message, ToolRecord } from "../types";
import type { ConversationEntry } from "./conversationEntries";
import {
  answerInPlaceOf,
  IN_PLACE_MAX_CHARS,
  IN_PLACE_MAX_OPTIONS,
  pendingQuestionOf,
  waitingEntriesOf,
} from "./overviewNeeds";

function msg(id: string, patch: Partial<Message> = {}): Message {
  return { id, role: "user", content: id, timestamp: 1, ...patch };
}

function askingTurn(id: string): Message {
  const toolCalls: ChatToolCall[] = [{ id: `call-${id}`, name: "ask_user", arguments: "{}" }];
  return msg(id, { role: "assistant", content: "", toolCalls });
}

function askRow(id: string, question: string, options: string[]): Message {
  const record: ToolRecord = {
    callId: `call-${id}`,
    name: "ask_user",
    arguments: JSON.stringify({ question, options }),
    status: "ok",
    approval: "auto",
  };
  return msg(id, { role: "tool", kind: "tool", content: "Asked the user.", toolRecord: record });
}

function entry(id: string, status: ConversationEntry["status"]): ConversationEntry {
  return {
    id,
    sessionId: id,
    title: id,
    snippet: "",
    updatedAt: 1,
    pinned: false,
    hasFiles: false,
    messageCount: 1,
    modelId: null,
    status,
    scheduleId: null,
    searchText: "",
  };
}

describe("pendingQuestionOf", () => {
  it("returns the question when the conversation ends on an unanswered ask_user row", () => {
    const messages = [
      msg("u1"),
      askingTurn("a1"),
      askRow("q1", "Which report?", ["Last week", "30 days"]),
    ];
    expect(pendingQuestionOf(messages)).toEqual({
      question: "Which report?",
      options: ["Last week", "30 days"],
    });
  });

  it("returns null once the user has replied after the question", () => {
    const messages = [
      askRow("q1", "Which report?", ["Last week", "30 days"]),
      msg("u2", { content: "30 days" }),
    ];
    expect(pendingQuestionOf(messages)).toBeNull();
  });

  it("returns null when the conversation waits for something other than a question", () => {
    expect(pendingQuestionOf([msg("u1"), askingTurn("a1")])).toBeNull();
  });

  it("returns null for no messages", () => {
    expect(pendingQuestionOf([])).toBeNull();
  });
});

describe("answerInPlaceOf", () => {
  it("accepts a few short answers", () => {
    expect(answerInPlaceOf({ question: "q", options: ["Yes", "No"] })).toBe(true);
  });

  it("refuses more answers than the limit", () => {
    const options = Array.from({ length: IN_PLACE_MAX_OPTIONS + 1 }, (_, i) => `o${i}`);
    expect(answerInPlaceOf({ question: "q", options })).toBe(false);
  });

  it("refuses an answer longer than the limit, and counts characters not units", () => {
    const long = "x".repeat(IN_PLACE_MAX_CHARS + 1);
    expect(answerInPlaceOf({ question: "q", options: ["ok", long] })).toBe(false);
    const exact = "é".repeat(IN_PLACE_MAX_CHARS);
    expect(answerInPlaceOf({ question: "q", options: [exact, "ok"] })).toBe(true);
  });
});

describe("waitingEntriesOf", () => {
  it("keeps only the conversations that need the user, in their given order", () => {
    const entries = [
      entry("a", "running"),
      entry("b", "needs_you"),
      entry("c", null),
      entry("d", "needs_you"),
    ];
    expect(waitingEntriesOf(entries).map((e) => e.id)).toEqual(["b", "d"]);
  });
});
