import { describe, expect, it } from "vitest";
import type { Message } from "../types";
import { quickReplyButtons, userReplyAfter } from "./quickReplies";

function msg(id: string, patch: Partial<Message> = {}): Message {
  return { id, role: "user", content: id, timestamp: 1, ...patch };
}

describe("userReplyAfter", () => {
  it("is the text of the first user message after the question", () => {
    const messages = [
      msg("u0"),
      msg("q1", { role: "tool" }),
      msg("u1", { content: "  Yes  " }),
      msg("u2"),
    ];
    expect(userReplyAfter(messages, "q1")).toBe("Yes");
  });

  it("is null when no user message came after the question", () => {
    const messages = [msg("u0"), msg("q1", { role: "tool" }), msg("a1", { role: "assistant" })];
    expect(userReplyAfter(messages, "q1")).toBeNull();
  });

  it("ignores a user message before the question", () => {
    expect(
      userReplyAfter([msg("u0", { content: "old" }), msg("q1", { role: "tool" })], "q1"),
    ).toBeNull();
  });

  it("is null when the question is not in the list", () => {
    expect(userReplyAfter([msg("u0")], "missing")).toBeNull();
  });
});

describe("quickReplyButtons", () => {
  const options = ["Yes", "No"];

  it("are active while the conversation can take an answer and no reply came", () => {
    expect(quickReplyButtons(options, null, true)).toEqual([
      { text: "Yes", chosen: false, disabled: false },
      { text: "No", chosen: false, disabled: false },
    ]);
  });

  it("are off while the conversation cannot take an answer", () => {
    expect(quickReplyButtons(options, null, false).every((button) => button.disabled)).toBe(true);
  });

  it("are all off after a reply, and mark the one with the reply's text", () => {
    expect(quickReplyButtons(options, "No", true)).toEqual([
      { text: "Yes", chosen: false, disabled: true },
      { text: "No", chosen: true, disabled: true },
    ]);
  });

  it("mark nothing when the reply is a typed answer that matches no option", () => {
    const buttons = quickReplyButtons(options, "Maybe later", true);
    expect(buttons.some((button) => button.chosen)).toBe(false);
    expect(buttons.every((button) => button.disabled)).toBe(true);
  });
});
