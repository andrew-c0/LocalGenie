import { describe, expect, it } from "vitest";
import type { Message } from "../types";
import { earlierReplyView } from "./earlierReply";

const reply = (content: string, extra: Partial<Message> = {}): Message => ({
  id: "r1",
  role: "assistant",
  content,
  timestamp: 2,
  ...extra,
});

describe("earlierReplyView", () => {
  it("sends the answer of a reply with thinking, and counts the thinking as stripped", () => {
    expect(earlierReplyView(reply("<think>plan it</think>\n\nThe answer."))).toEqual({
      content: "The answer.",
      strippedChars: 7,
    });
  });

  it("keeps the text of a reply without thinking", () => {
    expect(earlierReplyView(reply("Plain answer."))).toEqual({
      content: "Plain answer.",
      strippedChars: 0,
    });
  });

  it("keeps the whole text of a reply with no answer and no calls", () => {
    const thinkingOnly = "<think>only thinking</think>";
    expect(earlierReplyView(reply(thinkingOnly))).toEqual({
      content: thinkingOnly,
      strippedChars: 0,
    });
  });

  it("sends empty text for a reply with calls and no answer, and strips its thinking", () => {
    const withCalls = reply("<think>call a tool</think>", {
      toolCalls: [{ id: "c1", name: "read_text_file", arguments: "{}" }],
    });
    expect(earlierReplyView(withCalls)).toEqual({ content: "", strippedChars: 11 });
  });
});
