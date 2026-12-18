import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatSession, Message } from "../types";
import {
  ensureMessagesLoaded,
  hasMessages,
  mergeLoadedMessages,
  messagesOf,
  useChatStore,
} from "./chatStore";

const dbMock = vi.hoisted(() => ({ loadSessionMessages: vi.fn() }));
vi.mock("../services/database", () => dbMock);

function msg(id: string, role: Message["role"] = "user"): Message {
  return { id, role, content: id, timestamp: 1 };
}

function summaryRow(id: string, coversThroughId: string | null): Message {
  return {
    id,
    role: "system",
    kind: "system",
    systemType: "summary",
    content: "summary",
    timestamp: 1,
    coversThroughId,
  };
}

function sessionWith(messages: Message[]): ChatSession {
  return {
    id: "chat",
    title: "Chat",
    messages,
    contextChars: 0,

    messagesLoaded: true,
    messageCount: 0,
    hasFiles: false,
    latestReply: "",
    latestModelId: null,
    createdAt: 1,
    updatedAt: 1,
    pinned: false,
  };
}

/** A conversation whose first two messages are covered by a summary row. */
function summarisedChat(): Message[] {
  return [msg("a"), msg("b", "assistant"), summaryRow("s", "b"), msg("c"), msg("d", "assistant")];
}

function idsOf(sessionId: string): string[] {
  return messagesOf(sessionId).map((m) => m.id);
}

beforeEach(() => {
  useChatStore.setState({
    sessions: [sessionWith(summarisedChat())],
    compacting: false,
    compactionJobId: null,
  });
});

describe("removeMessagesFrom", () => {
  it("removes a message after the summary and every message after it", () => {
    useChatStore.getState().removeMessagesFrom("chat", "c");
    expect(idsOf("chat")).toEqual(["a", "b", "s"]);
  });

  it("refuses a covered message, so nothing is removed", () => {
    useChatStore.getState().removeMessagesFrom("chat", "a");
    expect(idsOf("chat")).toEqual(["a", "b", "s", "c", "d"]);
  });

  it("refuses a summary row, so nothing is removed", () => {
    useChatStore.getState().removeMessagesFrom("chat", "s");
    expect(idsOf("chat")).toEqual(["a", "b", "s", "c", "d"]);
  });
});

describe("removeMessagesAfter", () => {
  it("keeps the message and removes the ones after it", () => {
    useChatStore.getState().removeMessagesAfter("chat", "c");
    expect(idsOf("chat")).toEqual(["a", "b", "s", "c"]);
  });

  it("refuses when the range after the message holds a summary row", () => {
    const chat = [msg("a"), summaryRow("s1", "a"), msg("b"), summaryRow("s2", null), msg("c")];
    useChatStore.setState({ sessions: [sessionWith(chat)] });
    useChatStore.getState().removeMessagesAfter("chat", "b");
    expect(idsOf("chat")).toEqual(["a", "s1", "b", "s2", "c"]);
  });
});

describe("setCompacting", () => {
  it("marks a summary as running under its job, and clears the mark", () => {
    useChatStore.getState().setCompacting("job-1");
    expect(useChatStore.getState().compacting).toBe(true);
    expect(useChatStore.getState().compactionJobId).toBe("job-1");

    useChatStore.getState().setCompacting(null);
    expect(useChatStore.getState().compacting).toBe(false);
    expect(useChatStore.getState().compactionJobId).toBeNull();
  });

  it("records the session the summary belongs to, and forgets it when the mark clears", () => {
    useChatStore.getState().setCompacting("job-2", "chat");
    expect(useChatStore.getState().compactingSessionId).toBe("chat");

    useChatStore.getState().setCompacting(null);
    expect(useChatStore.getState().compactingSessionId).toBeNull();
  });
});

describe("setToolRunSessionId", () => {
  it("names the chat whose tool run is in progress, and clears it with null", () => {
    useChatStore.getState().setToolRunSessionId("chat");
    expect(useChatStore.getState().toolRunSessionId).toBe("chat");

    useChatStore.getState().setToolRunSessionId(null);
    expect(useChatStore.getState().toolRunSessionId).toBeNull();
  });
});

describe("updateMessageToolCalls", () => {
  it("sets the calls of the given reply and leaves the other messages alone", () => {
    useChatStore.setState({ sessions: [sessionWith([msg("u", "user"), msg("r", "assistant")])] });
    const calls = [{ id: "c1", name: "list_directory", arguments: "{}" }];

    useChatStore.getState().updateMessageToolCalls("chat", "r", calls);

    const messages = messagesOf("chat");
    expect(messages[1].toolCalls).toEqual(calls);
    expect(messages[0].toolCalls).toBeUndefined();
    expect(messages[1].content).toBe("r");
  });
});

describe("Dispatch sessions", () => {
  function taskSession(id: string): ChatSession {
    return { ...sessionWith([]), id, kind: "dispatch" };
  }

  it("does not reuse an empty Dispatch session as the new-chat draft", () => {
    useChatStore.setState({ sessions: [taskSession("task")], activeSessionId: null });
    const id = useChatStore.getState().createSession();
    expect(id).not.toBe("task");
    expect(useChatStore.getState().sessions.map((s) => s.id)).toContain("task");
  });

  it("keeps an empty Dispatch session when the empty drafts are discarded", () => {
    const draft = { ...sessionWith([]), id: "draft" };
    useChatStore.setState({ sessions: [taskSession("task"), draft] });
    useChatStore.getState().discardEmptySessions(null);
    expect(useChatStore.getState().sessions.map((s) => s.id)).toEqual(["task"]);
  });

  it("falls back to a chat, not a Dispatch session, when the open chat is deleted", () => {
    useChatStore.setState({
      sessions: [taskSession("task"), sessionWith(summarisedChat())],
      activeSessionId: "chat",
    });
    useChatStore.getState().deleteSession("chat");
    expect(useChatStore.getState().activeSessionId).toBeNull();
  });

  it("adds a session once, and replaces it when the id is already there", () => {
    useChatStore.setState({ sessions: [] });
    useChatStore.getState().addSession(taskSession("task"));
    useChatStore.getState().addSession({ ...taskSession("task"), title: "Renamed" });
    const sessions = useChatStore.getState().sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0].title).toBe("Renamed");
  });
});

/** A conversation the list has, whose messages are not read yet. */
function unloadedSession(id: string, messageCount: number): ChatSession {
  return { ...sessionWith([]), id, messagesLoaded: false, messageCount };
}

/** A message with a given time, for the order of a merged conversation. */
function timed(id: string, timestamp: number): Message {
  return { id, role: "user", content: id, timestamp };
}

function sessionNow(id: string): ChatSession | undefined {
  return useChatStore.getState().sessions.find((s) => s.id === id);
}

describe("hasMessages", () => {
  it("is true for a loaded conversation with messages, and false for an empty one", () => {
    expect(hasMessages(sessionWith([msg("a")]))).toBe(true);
    expect(hasMessages(sessionWith([]))).toBe(false);
  });

  it("is true for a stored conversation whose messages are not read yet", () => {
    expect(hasMessages(unloadedSession("u", 4))).toBe(true);
  });

  it("is false for an unloaded conversation with no stored message", () => {
    expect(hasMessages(unloadedSession("u", 0))).toBe(false);
  });

  it("is true for an unloaded conversation that has a message added in memory", () => {
    const session = { ...unloadedSession("u", 0), messages: [msg("new")] };
    expect(hasMessages(session)).toBe(true);
  });
});

describe("mergeLoadedMessages", () => {
  it("keeps the loaded messages and the local ones not among them, in time order", () => {
    const merged = mergeLoadedMessages(
      [timed("a", 1), timed("b", 2)],
      [timed("new", 3), timed("a", 1)],
    );
    expect(merged.map((m) => m.id)).toEqual(["a", "b", "new"]);
  });

  it("takes the loaded copy of a message that is in both", () => {
    const loaded = { ...timed("a", 1), content: "stored" };
    const local = { ...timed("a", 1), content: "in memory" };
    expect(mergeLoadedMessages([loaded], [local])[0].content).toBe("stored");
  });
});

describe("loadMessages", () => {
  beforeEach(() => {
    dbMock.loadSessionMessages.mockReset();
    useChatStore.setState({ sessions: [unloadedSession("u", 2)], messageLoads: {} });
  });

  it("reads the messages of an unloaded conversation and marks it loaded", async () => {
    dbMock.loadSessionMessages.mockResolvedValue([timed("a", 1), timed("b", 2)]);
    await useChatStore.getState().loadMessages("u");
    expect(dbMock.loadSessionMessages).toHaveBeenCalledWith("u");
    expect(sessionNow("u")).toMatchObject({ messagesLoaded: true });
    expect(messagesOf("u").map((m) => m.id)).toEqual(["a", "b"]);
    expect(useChatStore.getState().messageLoads.u).toBeUndefined();
  });

  it("reports a loading state while the read runs", async () => {
    let finish: (messages: Message[]) => void = () => undefined;
    dbMock.loadSessionMessages.mockReturnValue(
      new Promise<Message[]>((resolve) => {
        finish = resolve;
      }),
    );
    const load = useChatStore.getState().loadMessages("u");
    expect(useChatStore.getState().messageLoads.u).toEqual({ status: "loading" });
    finish([]);
    await load;
    expect(useChatStore.getState().messageLoads.u).toBeUndefined();
  });

  it("shares one read between two calls", async () => {
    let finish: (messages: Message[]) => void = () => undefined;
    dbMock.loadSessionMessages.mockReturnValue(
      new Promise<Message[]>((resolve) => {
        finish = resolve;
      }),
    );
    const first = useChatStore.getState().loadMessages("u");
    const second = useChatStore.getState().loadMessages("u");
    finish([timed("a", 1)]);
    await Promise.all([first, second]);
    expect(dbMock.loadSessionMessages).toHaveBeenCalledTimes(1);
    expect(messagesOf("u")).toHaveLength(1);
  });

  it("keeps a message added while the read runs, in time order", async () => {
    let finish: (messages: Message[]) => void = () => undefined;
    dbMock.loadSessionMessages.mockReturnValue(
      new Promise<Message[]>((resolve) => {
        finish = resolve;
      }),
    );
    const load = useChatStore.getState().loadMessages("u");
    useChatStore.getState().addMessage("u", timed("added", 9));
    finish([timed("a", 1), timed("b", 2)]);
    await load;
    expect(messagesOf("u").map((m) => m.id)).toEqual(["a", "b", "added"]);
    expect(sessionNow("u")).toMatchObject({ messagesLoaded: true });
  });

  it("records a failure, and reads again on the next call", async () => {
    dbMock.loadSessionMessages.mockRejectedValueOnce("database is locked");
    await expect(useChatStore.getState().loadMessages("u")).rejects.toBe("database is locked");
    expect(useChatStore.getState().messageLoads.u).toEqual({
      status: "failed",
      error: "database is locked",
    });
    expect(sessionNow("u")).toMatchObject({ messagesLoaded: false });

    dbMock.loadSessionMessages.mockResolvedValueOnce([timed("a", 1)]);
    await useChatStore.getState().loadMessages("u");
    expect(dbMock.loadSessionMessages).toHaveBeenCalledTimes(2);
    expect(sessionNow("u")).toMatchObject({ messagesLoaded: true });
    expect(useChatStore.getState().messageLoads.u).toBeUndefined();
  });

  it("does nothing for a loaded conversation or one that is not in the store", async () => {
    await useChatStore.getState().loadMessages("chat");
    await useChatStore.getState().loadMessages("missing");
    expect(dbMock.loadSessionMessages).not.toHaveBeenCalled();
  });

  it("is what ensureMessagesLoaded runs for a non-React caller", async () => {
    dbMock.loadSessionMessages.mockResolvedValue([]);
    await ensureMessagesLoaded("u");
    expect(dbMock.loadSessionMessages).toHaveBeenCalledWith("u");
  });
});

describe("writes to a loaded conversation", () => {
  it("keeps the context size of a loaded conversation counted from its messages", () => {
    useChatStore.setState({ sessions: [sessionWith([])] });
    useChatStore.getState().addMessage("chat", { ...msg("a"), content: "12345" });
    expect(sessionNow("chat")).toMatchObject({ contextChars: 5 });
  });
});

describe("discardEmptySessions with stored conversations", () => {
  it("keeps a stored conversation whose messages are not read, and drops an empty draft", () => {
    useChatStore.setState({
      sessions: [unloadedSession("stored", 3), { ...sessionWith([]), id: "draft" }],
    });
    useChatStore.getState().discardEmptySessions(null);
    expect(useChatStore.getState().sessions.map((s) => s.id)).toEqual(["stored"]);
  });
});

describe("createSession with stored conversations", () => {
  it("does not reuse a stored conversation as the new-chat draft", () => {
    useChatStore.setState({ sessions: [unloadedSession("stored", 3)], activeSessionId: null });
    const id = useChatStore.getState().createSession();
    expect(id).not.toBe("stored");
  });

  it("reuses an empty draft", () => {
    useChatStore.setState({ sessions: [{ ...sessionWith([]), id: "draft" }] });
    expect(useChatStore.getState().createSession()).toBe("draft");
  });
});
