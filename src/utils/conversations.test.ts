import { describe, expect, it } from "vitest";
import type { ChatSession } from "../types";
import { chatSessionsOf } from "./conversations";

function session(id: string): ChatSession {
  return {
    id,
    title: id,
    messages: [],
    contextChars: 0,

    messagesLoaded: true,
    messageCount: 0,
    hasFiles: false,
    latestReply: "",
    latestModelId: null,
    createdAt: 0,
    updatedAt: 0,
    pinned: false,
  };
}

describe("chatSessionsOf", () => {
  it("leaves out a Dispatch task's session and keeps the conversations in order", () => {
    const dispatch: ChatSession = { ...session("task"), kind: "dispatch" };
    const chat: ChatSession = { ...session("chat"), kind: "chat" };
    const legacy = session("legacy");
    expect(chatSessionsOf([dispatch, chat, legacy]).map((s) => s.id)).toEqual(["chat", "legacy"]);
  });
});
