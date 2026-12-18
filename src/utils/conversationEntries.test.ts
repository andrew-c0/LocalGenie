import { describe, expect, it } from "vitest";
import type { ChatSession, DispatchTask, Message } from "../types";
import {
  chatEntriesOf,
  chatEntryOf,
  conversationMetaOf,
  dispatchEntriesOf,
  dispatchEntryOf,
  hasFilesOf,
  latestReplyOf,
  SNIPPET_MAX_CHARS,
  snippetOf,
} from "./conversationEntries";
import { dispatchTaskFixture, messageOf, sessionOf } from "./testFixtures";

const DAY = 86_400_000;

describe("snippetOf", () => {
  it("runs whitespace together on one line", () => {
    expect(snippetOf("first line\n\n  second   line")).toBe("first line second line");
  });

  it("cuts long text with an ellipsis, counting characters", () => {
    const text = "é".repeat(SNIPPET_MAX_CHARS + 10);
    const snippet = snippetOf(text);
    expect(Array.from(snippet)).toHaveLength(SNIPPET_MAX_CHARS + 1);
    expect(snippet.endsWith("…")).toBe(true);
  });

  it("keeps short text whole and returns an empty string for blank text", () => {
    expect(snippetOf("short")).toBe("short");
    expect(snippetOf("   \n ")).toBe("");
  });

  it("shows a reply as plain text, reading its markdown before the line breaks go", () => {
    expect(snippetOf("## Plan\n\n- **first** step\n- second `step`")).toBe(
      "Plan first step second step",
    );
    expect(snippetOf("| a | b |\n|---|---|\n| 1 | 2 |")).toBe("a · b 1 · 2");
    expect(snippetOf("Read [the docs](https://example.com) and snake_case_name")).toBe(
      "Read the docs and snake_case_name",
    );
  });

  it("keeps arithmetic and a cut-off marker readable", () => {
    expect(snippetOf("2*3 is 6")).toBe("2*3 is 6");
    expect(snippetOf("**Brief introduction to Vis")).toBe("Brief introduction to Vis");
  });
});

describe("latestReplyOf", () => {
  it("returns the newest assistant reply", () => {
    const messages: Message[] = [
      messageOf({ id: "1", role: "assistant", content: "old" }),
      messageOf({ id: "2", role: "user", content: "question" }),
      messageOf({ id: "3", role: "assistant", content: "new" }),
      messageOf({ id: "4", role: "user", content: "later" }),
    ];
    expect(latestReplyOf(messages)).toBe("new");
  });

  it("skips errors and empty replies", () => {
    const messages: Message[] = [
      messageOf({ id: "1", role: "assistant", content: "kept" }),
      messageOf({ id: "2", role: "assistant", content: "boom", isError: true }),
      messageOf({ id: "3", role: "assistant", content: "  " }),
    ];
    expect(latestReplyOf(messages)).toBe("kept");
    expect(latestReplyOf([messageOf({ role: "user", content: "hi" })])).toBe("");
  });
});

describe("hasFilesOf", () => {
  it("is true when a message carries an attachment", () => {
    const withFile = messageOf({
      attachments: [{ name: "a.txt" } as NonNullable<Message["attachments"]>[number]],
    });
    expect(hasFilesOf([messageOf(), withFile])).toBe(true);
    expect(hasFilesOf([messageOf()])).toBe(false);
  });
});

describe("chatEntryOf", () => {
  it("has no entry for an empty draft", () => {
    expect(chatEntryOf(sessionOf({ id: "draft" }))).toBeNull();
  });

  it("takes the title, reply, count, pin and model of a chat", () => {
    const session = sessionOf({
      id: "chat",
      title: "Plans",
      pinned: true,
      updatedAt: 500,
      messages: [
        messageOf({ id: "1", role: "user", content: "hello" }),
        messageOf({ id: "2", role: "assistant", content: "hi there", modelId: "llama" }),
        messageOf({ id: "3", role: "system", content: "model changed", kind: "system" }),
      ],
    });
    expect(chatEntryOf(session)).toMatchObject({
      id: "chat",
      sessionId: "chat",
      title: "Plans",
      snippet: "hi there",
      pinned: true,
      updatedAt: 500,
      messageCount: 2,
      modelId: "llama",
      status: null,
      scheduleId: null,
    });
  });

  it("prefers the session's own model over the reply's", () => {
    const session: ChatSession = sessionOf({
      id: "chat",
      modelId: "set-model",
      messages: [messageOf({ role: "assistant", content: "x", modelId: "reply-model" })],
    });
    expect(chatEntryOf(session)?.modelId).toBe("set-model");
  });

  it("searches the title and the user and assistant text, not the tool results", () => {
    const session = sessionOf({
      id: "chat",
      title: "Trip",
      messages: [
        messageOf({ role: "user", content: "Pack a Jacket" }),
        messageOf({ role: "tool", kind: "tool", content: "secret-tool-output" }),
      ],
    });
    const text = chatEntryOf(session)?.searchText ?? "";
    expect(text).toContain("trip");
    expect(text).toContain("pack a jacket");
    expect(text).not.toContain("secret-tool-output");
  });
});

/** A listed conversation: its messages are not read, and the summary values stand for them. */
function listedOf(
  overrides: Partial<ChatSession> & { id: string; messageCount: number },
): ChatSession {
  return sessionOf({
    messagesLoaded: false,
    hasFiles: false,
    latestReply: "",
    latestModelId: null,
    ...overrides,
  });
}

describe("chatEntryOf for a conversation whose messages are not read", () => {
  const messages: Message[] = [
    messageOf({
      id: "1",
      role: "user",
      content: "hello",
      attachments: [{ name: "a.txt" } as NonNullable<Message["attachments"]>[number]],
    }),
    messageOf({ id: "2", role: "assistant", content: "hi there", modelId: "llama" }),
    messageOf({ id: "3", role: "system", content: "model changed", kind: "system" }),
  ];

  it("gives the same entry as the loaded messages, except the text a search reads", () => {
    const loaded = sessionOf({ id: "chat", title: "Plans", updatedAt: 500, messages });
    const listed = listedOf({
      id: "chat",
      title: "Plans",
      updatedAt: 500,
      messageCount: 2,
      hasFiles: true,
      latestReply: "hi there",
      latestModelId: "llama",
    });
    const fromLoaded = chatEntryOf(loaded);
    expect(fromLoaded).not.toBeNull();
    expect(chatEntryOf(listed)).toEqual({ ...fromLoaded, searchText: "plans" });
  });

  it("searches only the title until the messages are read", () => {
    const listed = listedOf({ id: "chat", title: "Plans", messageCount: 2 });
    expect(chatEntryOf(listed)?.searchText).toBe("plans");
  });

  it("has no entry for a stored count of zero", () => {
    expect(chatEntryOf(listedOf({ id: "empty", messageCount: 0 }))).toBeNull();
  });

  it("keeps the same entry object while its session is unchanged", () => {
    const session = sessionOf({ id: "chat", messages });
    expect(chatEntryOf(session)).toBe(chatEntryOf(session));
    const [first] = chatEntriesOf([session]);
    expect(chatEntriesOf([session])[0]).toBe(first);
  });
});

describe("chatEntriesOf", () => {
  it("leaves out Dispatch sessions and drafts, and sorts the rest newest first", () => {
    const sessions: ChatSession[] = [
      sessionOf({ id: "old", updatedAt: 1, messages: [messageOf()] }),
      sessionOf({ id: "draft", updatedAt: 9 }),
      sessionOf({ id: "task", kind: "dispatch", updatedAt: 8, messages: [messageOf()] }),
      sessionOf({ id: "new", updatedAt: 5, messages: [messageOf()] }),
    ];
    expect(chatEntriesOf(sessions).map((entry) => entry.id)).toEqual(["new", "old"]);
  });
});

describe("dispatchEntryOf", () => {
  it("takes the latest reply of the session, else the report", () => {
    const task = dispatchTaskFixture({ id: "t", goal: "Plan the week", report: "Final report" });
    const withReply = sessionOf({
      id: task.sessionId,
      messages: [messageOf({ role: "assistant", content: "Halfway there" })],
    });
    expect(dispatchEntryOf(task, withReply, {}).snippet).toBe("Halfway there");
    expect(dispatchEntryOf(task, undefined, {}).snippet).toBe("Final report");
  });

  it("uses the title from the titles map, and carries the status and schedule", () => {
    const task = dispatchTaskFixture({
      id: "t",
      goal: "goal text",
      status: "needs_you",
      scheduleId: "s1",
    });
    const entry = dispatchEntryOf(task, undefined, { [task.sessionId]: "Renamed" });
    expect(entry).toMatchObject({
      id: "t",
      sessionId: task.sessionId,
      title: "Renamed",
      status: "needs_you",
      scheduleId: "s1",
      pinned: false,
    });
  });

  it("reads the pin from the task's session", () => {
    const task = dispatchTaskFixture({ id: "t" });
    const session = sessionOf({ id: task.sessionId, pinned: true });
    expect(dispatchEntryOf(task, session, {}).pinned).toBe(true);
  });

  it("is active from its latest run or its session, whichever is later", () => {
    const task = dispatchTaskFixture({ id: "t", createdAt: 10, startedAt: 20, finishedAt: 30 });
    expect(dispatchEntryOf(task, undefined, {}).updatedAt).toBe(30);
    const session = sessionOf({ id: task.sessionId, updatedAt: 99 });
    expect(dispatchEntryOf(task, session, {}).updatedAt).toBe(99);
  });
});

describe("dispatchEntriesOf", () => {
  it("lists every task newest first", () => {
    const tasks: DispatchTask[] = [
      dispatchTaskFixture({ id: "a", createdAt: 1 }),
      dispatchTaskFixture({ id: "b", createdAt: 7 }),
    ];
    const entries = dispatchEntriesOf(tasks, []);
    expect(entries.map((entry) => entry.id)).toEqual(["b", "a"]);
  });
});

describe("conversationMetaOf", () => {
  const entry = dispatchEntryOf(dispatchTaskFixture({ id: "t", createdAt: 0 }), undefined, {});

  it("says how long ago, and the message count in words", () => {
    const now = 3 * DAY;
    expect(conversationMetaOf({ ...entry, updatedAt: 0, messageCount: 1 }, now)).toBe(
      "3 days ago · 1 message",
    );
  });

  it("adds the model only when asked and known", () => {
    const withModel = { ...entry, updatedAt: 0, messageCount: 2, modelId: "org/Llama-3" };
    expect(conversationMetaOf(withModel, 0)).toBe("just now · 2 messages");
    expect(conversationMetaOf(withModel, 0, true)).toBe("just now · 2 messages · Llama-3");
  });
});

describe("dispatchEntryOf for a session whose messages are not read", () => {
  it("reads the reply, the count and the files from the stored summary", () => {
    const task = dispatchTaskFixture({
      id: "t1",
      sessionId: "s1",
      goal: "Check disks",
      report: "fallback",
    });
    const listed = listedOf({
      id: "s1",
      kind: "dispatch",
      title: "Check disks",
      messageCount: 4,
      hasFiles: true,
      latestReply: "Disks are fine.",
      latestModelId: "qwen",
    });
    expect(dispatchEntryOf(task, listed, {})).toMatchObject({
      snippet: "Disks are fine.",
      messageCount: 4,
      hasFiles: true,
      modelId: "qwen",
      searchText: "check disks\ncheck disks",
    });
  });

  it("falls back to the report when the stored summary has no reply", () => {
    const task = dispatchTaskFixture({
      id: "t1",
      sessionId: "s1",
      goal: "Check disks",
      report: "All done.",
    });
    const listed = listedOf({ id: "s1", kind: "dispatch", messageCount: 0 });
    expect(dispatchEntryOf(task, listed, {}).snippet).toBe("All done.");
  });
});
