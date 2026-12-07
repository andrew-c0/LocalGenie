import { describe, expect, it } from "vitest";
import type { ChatToolCall, GenerationStats, Message } from "../types";
import {
  continueAction,
  finalAnswerOf,
  incompleteLastReply,
  isIncompleteReply,
} from "./dispatchContinue";

function message(role: Message["role"], content: string, extra: Partial<Message> = {}): Message {
  return { id: `${role}-${content}`, role, content, timestamp: 1, ...extra };
}

const call: ChatToolCall = { id: "c1", name: "read_text_file", arguments: "{}" };
const summary = message("system", "Earlier work.", { kind: "system", systemType: "summary" });
const stats: GenerationStats = {
  timeToFirstToken: 10,
  totalTime: 900,
  tokenCount: 40,
  promptChars: 9,
};

/** A reply that finished normally: a finish reason and stats, as the chat stores them when the stream ends. */
function finished(content: string, extra: Partial<Message> = {}): Message {
  return message("assistant", content, { finishReason: "stop", stats, ...extra });
}

describe("continueAction", () => {
  it.each<[string, Message[], "finished" | "run"]>([
    ["no messages", [], "run"],
    ["a user message last", [message("user", "Write it")], "run"],
    ["a final reply with text", [message("user", "Write it"), finished("Here it is.")], "finished"],
    [
      "a final reply followed by a summary line only",
      [message("user", "Write it"), finished("Here it is."), summary],
      "finished",
    ],
    [
      "a final reply with an answer after its thinking block",
      [message("user", "Write it"), finished("<think>plan</think>Here it is.")],
      "finished",
    ],
    ["a reply with an empty text", [message("user", "Write it"), finished("")], "run"],
    ["a reply with only spaces", [message("user", "Write it"), finished("   \n ")], "run"],
    [
      "a reply with a thinking block still open and no answer",
      [message("user", "Write it"), finished("<think>still thinking")],
      "run",
    ],
    [
      "a reply that made tool calls",
      [message("user", "Read it"), message("assistant", "Reading.", { toolCalls: [call] })],
      "run",
    ],
    [
      "a reply with calls and no text",
      [message("user", "Read it"), message("assistant", "", { toolCalls: [call] })],
      "run",
    ],
    [
      "a tool result last",
      [
        message("user", "Read it"),
        message("assistant", "Reading.", { toolCalls: [call] }),
        message("tool", "file text", { kind: "tool" }),
      ],
      "run",
    ],
    [
      "an error line last, after a reply",
      [message("user", "Write it"), finished("Here it is."), errorLine()],
      "run",
    ],
    [
      "a user message after the final reply",
      [message("user", "Write it"), finished("Here it is."), message("user", "More?")],
      "run",
    ],
    [
      "a reply cut off by closing the app: no finish reason and no stats",
      [message("user", "Write it"), message("assistant", "Here it")],
      "run",
    ],
    [
      "a reply cancelled before its end",
      [message("user", "Write it"), message("assistant", "Here it", { finishReason: "cancelled" })],
      "run",
    ],
    [
      "a reply with a finish reason but no stats",
      [message("user", "Write it"), message("assistant", "Here it is.", { finishReason: "stop" })],
      "finished",
    ],
  ])("%s", (_, messages, expected) => {
    expect(continueAction(messages)).toBe(expected);
  });
});

describe("finalAnswerOf", () => {
  it("is the trimmed text of the final reply, without its thinking block", () => {
    const messages = [message("user", "Write it"), finished("<think>plan</think>  Here it is.  ")];
    expect(finalAnswerOf(messages)).toBe("Here it is.");
  });

  it("is empty when the conversation is not finished", () => {
    expect(finalAnswerOf([message("user", "Write it")])).toBe("");
  });

  it("is empty for a reply cut off before its end, so the text is not reported as an answer", () => {
    const messages = [message("user", "Write it"), message("assistant", "Here it")];
    expect(finalAnswerOf(messages)).toBe("");
  });
});

describe("isIncompleteReply", () => {
  it("is true for a reply with neither a finish reason nor stats", () => {
    expect(isIncompleteReply(message("assistant", "Here it"))).toBe(true);
  });

  it("is true for a cancelled reply", () => {
    expect(isIncompleteReply(message("assistant", "Here it", { finishReason: "cancelled" }))).toBe(
      true,
    );
  });

  it("is true for a reply stopped at the length limit, which is not a final answer", () => {
    expect(isIncompleteReply(message("assistant", "Here it", { finishReason: "length" }))).toBe(
      true,
    );
  });

  it("is false for a reply that finished normally", () => {
    expect(isIncompleteReply(finished("Here it is."))).toBe(false);
  });

  it("is false for a reply with stats but no finish reason, as a reply the server did not label", () => {
    expect(isIncompleteReply(message("assistant", "Here it is.", { stats }))).toBe(false);
  });

  it("is false for a reply that made tool calls", () => {
    expect(isIncompleteReply(message("assistant", "Reading.", { toolCalls: [call] }))).toBe(false);
  });

  it("is false for a user message, a tool row and an error line", () => {
    expect(isIncompleteReply(message("user", "Write it"))).toBe(false);
    expect(isIncompleteReply(message("tool", "file text", { kind: "tool" }))).toBe(false);
    expect(isIncompleteReply(errorLine())).toBe(false);
  });
});

describe("incompleteLastReply", () => {
  it("returns the last spoken message when it is an incomplete reply", () => {
    const cut = message("assistant", "Here it", { id: "cut" });
    expect(incompleteLastReply([message("user", "Write it"), cut, summary])).toBe(cut);
  });

  it("returns undefined when the last reply finished", () => {
    expect(incompleteLastReply([message("user", "Write it"), finished("Here it is.")])).toBe(
      undefined,
    );
  });

  it("returns undefined when the last spoken message is not a reply", () => {
    expect(incompleteLastReply([message("user", "Write it")])).toBeUndefined();
    expect(incompleteLastReply([])).toBeUndefined();
  });
});

function errorLine(): Message {
  return message("assistant", "Something failed.", { isError: true });
}
