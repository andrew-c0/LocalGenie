import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeMock = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

import {
  loadDispatchSampling,
  loadReplyStats,
  loadSessionMessages,
  loadSessions,
  messagesFromRows,
  saveDispatchSampling,
  saveMessage,
  searchConversationIds,
} from "./database";

const session = {
  id: "s1",
  title: "t",
  model_id: null,
  context_chars: 0,
  created_at: 1,
  updated_at: 9,
  pinned: false,
  settings_overrides: null,
  kind: "chat",
};

/** A listed conversation as `load_sessions` returns it: the row plus the computed summary values. */
const summary = {
  ...session,
  message_count: 0,
  has_files: false,
  latest_reply: "",
  latest_model_id: null,
};

/** What `load_session_messages` returns for one conversation. */
function stored(messages: unknown[], errors: unknown[] = []) {
  return { messages, errors };
}

describe("loadSessions", () => {
  beforeEach(() => invokeMock.mockReset());

  it("lists conversations without messages, with their summary values", async () => {
    invokeMock.mockResolvedValue([
      {
        ...summary,
        model_id: "llama",
        pinned: true,
        message_count: 3,
        has_files: true,
        latest_reply: "the answer",
        latest_model_id: "qwen",
      },
    ]);
    const [s] = await loadSessions();
    expect(invokeMock).toHaveBeenCalledWith("load_sessions");
    expect(s).toMatchObject({
      id: "s1",
      title: "t",
      messages: [],
      messagesLoaded: false,
      messageCount: 3,
      hasFiles: true,
      latestReply: "the answer",
      latestModelId: "qwen",
      modelId: "llama",
      pinned: true,
      kind: "chat",
    });
  });

  it("reads a null model and a missing kind as the defaults", async () => {
    invokeMock.mockResolvedValue([{ ...summary, kind: "something-else", model_id: null }]);
    const [s] = await loadSessions();
    expect(s.kind).toBe("chat");
    expect(s.modelId).toBeUndefined();
    expect(s.latestModelId).toBeNull();
  });

  it("keeps the stored overrides of a listed conversation", async () => {
    invokeMock.mockResolvedValue([
      { ...summary, settings_overrides: JSON.stringify({ temperature: 0.4 }) },
    ]);
    const [s] = await loadSessions();
    expect(s.settingsOverrides).toEqual({ temperature: 0.4 });
  });
});

describe("loadSessionMessages", () => {
  beforeEach(() => invokeMock.mockReset());

  it("reads one conversation's messages by its id", async () => {
    invokeMock.mockResolvedValue(stored([]));
    await loadSessionMessages("s1");
    expect(invokeMock).toHaveBeenCalledWith("load_session_messages", { sessionId: "s1" });
  });

  it("restores finish_reason on messages", async () => {
    invokeMock.mockResolvedValue(
      stored([
        {
          id: "m1",
          session_id: "s1",
          role: "assistant",
          content: "hi",
          model_id: null,
          created_at: 2,
          finish_reason: "length",
        },
        {
          id: "m2",
          session_id: "s1",
          role: "user",
          content: "q",
          model_id: null,
          created_at: 1,
          finish_reason: null,
        },
      ]),
    );
    const messages = await loadSessionMessages("s1");
    expect(messages.map((m) => m.finishReason)).toEqual([undefined, "length"]);
  });

  it("leaves stats undefined when the message has no stats columns set", async () => {
    invokeMock.mockResolvedValue(
      stored([
        {
          id: "m1",
          session_id: "s1",
          role: "assistant",
          content: "old reply",
          model_id: null,
          created_at: 2,
          finish_reason: null,
          time_to_first_token_ms: null,
          total_time_ms: null,
          token_count: null,
          prompt_chars: null,
        },
      ]),
    );
    const [message] = await loadSessionMessages("s1");
    expect(message.stats).toBeUndefined();
  });

  it("maps all four stats columns into Message.stats", async () => {
    invokeMock.mockResolvedValue(
      stored([
        {
          id: "m1",
          session_id: "s1",
          role: "assistant",
          content: "hi",
          model_id: null,
          created_at: 2,
          finish_reason: "stop",
          time_to_first_token_ms: 120,
          total_time_ms: 900,
          token_count: 42,
          prompt_chars: 7,
        },
      ]),
    );
    const [message] = await loadSessionMessages("s1");
    expect(message.stats).toEqual({
      timeToFirstToken: 120,
      totalTime: 900,
      tokenCount: 42,
      promptChars: 7,
    });
  });

  it("returns errors as error messages placed by time", async () => {
    invokeMock.mockResolvedValue(
      stored(
        [
          {
            id: "m1",
            session_id: "s1",
            role: "user",
            content: "q",
            model_id: null,
            created_at: 1,
            finish_reason: null,
          },
          {
            id: "m2",
            session_id: "s1",
            role: "assistant",
            content: "partial",
            model_id: null,
            created_at: 2,
            finish_reason: null,
          },
        ],
        [
          { id: "e1", session_id: "s1", message_id: "m2", error: "stream broke", created_at: 3 },
          { id: "e2", session_id: "s1", message_id: null, error: "no reply", created_at: 0 },
        ],
      ),
    );
    const messages = await loadSessionMessages("s1");
    expect(messages.map((m) => m.id)).toEqual(["e2", "m1", "m2", "e1"]);
    const err = messages.find((m) => m.id === "e1");
    expect(err).toMatchObject({
      role: "assistant",
      content: "⚠️ Error: stream broke",
      isError: true,
    });
    expect(messages.filter((m) => m.id === "m2")).toHaveLength(1);
  });

  it("restores a tool row and the calls of its reply", async () => {
    const record = {
      callId: "c1",
      name: "read_text_file",
      arguments: '{"path":"a.txt"}',
      status: "ok",
      approval: "once",
      durationMs: 9,
    };
    const calls = [{ id: "c1", name: "read_text_file", arguments: '{"path":"a.txt"}' }];
    invokeMock.mockResolvedValue(
      stored([
        {
          id: "m1",
          session_id: "s1",
          role: "assistant",
          content: "",
          created_at: 1,
          finish_reason: null,
          kind: "text",
          toolCalls: JSON.stringify(calls),
          toolRecord: null,
        },
        {
          id: "t1",
          session_id: "s1",
          role: "tool",
          content: "hi",
          created_at: 2,
          kind: "tool",
          toolCalls: null,
          toolRecord: JSON.stringify(record),
        },
      ]),
    );
    const messages = await loadSessionMessages("s1");
    expect(messages[0]).toMatchObject({ role: "assistant", kind: "text", toolCalls: calls });
    expect(messages[1]).toMatchObject({ role: "tool", kind: "tool", toolRecord: record });
  });

  it("reads damaged tool JSON as absent instead of throwing", async () => {
    invokeMock.mockResolvedValue(
      stored([
        {
          id: "t1",
          session_id: "s1",
          role: "tool",
          content: "hi",
          created_at: 2,
          kind: "tool",
          toolCalls: "{oops",
          toolRecord: "{oops",
        },
      ]),
    );
    const [message] = await loadSessionMessages("s1");
    expect(message.toolCalls).toBeUndefined();
    expect(message.toolRecord).toBeUndefined();
  });

  it("reads an unknown conversation as no messages", async () => {
    invokeMock.mockResolvedValue(stored([], []));
    await expect(loadSessionMessages("missing")).resolves.toEqual([]);
  });
});

describe("messagesFromRows", () => {
  it("keeps the order of equal timestamps: the stored message before its error", () => {
    const row = {
      id: "m1",
      session_id: "s1",
      role: "assistant",
      content: "partial",
      model_id: null,
      created_at: 5,
      finish_reason: null,
      time_to_first_token_ms: null,
      total_time_ms: null,
      token_count: null,
      prompt_chars: null,
      attachments: null,
      prompt_tokens: null,
      completion_tokens: null,
      kind: "text",
      system_type: null,
      compute: null,
      covers_through_id: null,
      toolCalls: null,
      toolRecord: null,
    };
    const errors = [{ id: "e1", session_id: "s1", message_id: "m1", error: "x", created_at: 5 }];
    const messages = messagesFromRows([row], errors);
    expect(messages.map((m) => m.id)).toEqual(["m1", "e1"]);
  });
});

describe("saveMessage tool fields", () => {
  beforeEach(() => invokeMock.mockReset());

  it("sends toolCalls and toolRecord as JSON text, or null when absent", async () => {
    const record = {
      callId: "c1",
      name: "web_search",
      arguments: "{}",
      status: "denied" as const,
      approval: "auto" as const,
    };
    await saveMessage("s1", {
      id: "t1",
      role: "tool",
      kind: "tool",
      content: "",
      timestamp: 3,
      toolRecord: record,
    });
    expect(invokeMock).toHaveBeenLastCalledWith(
      "save_message",
      expect.objectContaining({
        message: expect.objectContaining({
          toolCalls: null,
          toolRecord: JSON.stringify(record),
        }),
      }),
    );

    await saveMessage("s1", {
      id: "a1",
      role: "assistant",
      content: "",
      timestamp: 2,
      toolCalls: [{ id: "c1", name: "web_search", arguments: "{}" }],
    });
    expect(invokeMock).toHaveBeenLastCalledWith(
      "save_message",
      expect.objectContaining({
        message: expect.objectContaining({
          toolCalls: JSON.stringify([{ id: "c1", name: "web_search", arguments: "{}" }]),
          toolRecord: null,
        }),
      }),
    );
  });
});

describe("Dispatch sampling profile", () => {
  // A block body: an arrow that returns the mock would be run as a teardown after each test.
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("reads the saved profile from the preference", async () => {
    invokeMock.mockResolvedValue(
      JSON.stringify({ temperature: 0.5, topP: 0.8, repetitionPenalty: 1.1 }),
    );
    await expect(loadDispatchSampling()).resolves.toEqual({
      temperature: 0.5,
      topP: 0.8,
      repetitionPenalty: 1.1,
    });
    expect(invokeMock).toHaveBeenCalledWith("get_preference", { key: "dispatch_sampling" });
  });

  it("reads the defaults when nothing is saved", async () => {
    invokeMock.mockResolvedValue(null);
    await expect(loadDispatchSampling()).resolves.toEqual({
      temperature: 0.3,
      topP: 0.9,
      repetitionPenalty: 1.05,
    });
  });

  it("reads the defaults for text that is not JSON, or a value out of range", async () => {
    invokeMock.mockResolvedValue("not json");
    await expect(loadDispatchSampling()).resolves.toMatchObject({ temperature: 0.3 });
    invokeMock.mockResolvedValue(
      JSON.stringify({ temperature: 7, topP: 0.9, repetitionPenalty: 1 }),
    );
    await expect(loadDispatchSampling()).resolves.toMatchObject({ temperature: 0.3, topP: 0.9 });
  });

  it("reads the defaults when the read fails", async () => {
    // A lazy rejection: a rejected value made up front is reported as unhandled before the read awaits it.
    invokeMock.mockImplementation(() => Promise.reject(new Error("db closed")));
    await expect(loadDispatchSampling()).resolves.toMatchObject({ repetitionPenalty: 1.05 });
  });

  it("saves a valid profile as JSON under the preference key", async () => {
    invokeMock.mockResolvedValue(undefined);
    await saveDispatchSampling({ temperature: 0.2, topP: 0.9, repetitionPenalty: 1.05, topK: 30 });
    expect(invokeMock).toHaveBeenCalledWith("set_preference", {
      key: "dispatch_sampling",
      value: JSON.stringify({ temperature: 0.2, topP: 0.9, repetitionPenalty: 1.05, topK: 30 }),
      prefType: "json",
    });
  });

  it("refuses to save a profile out of range, and writes nothing", async () => {
    await expect(
      saveDispatchSampling({ temperature: 0.2, topP: 0.9, repetitionPenalty: 3 }),
    ).rejects.toThrow("Repetition penalty must be between 1 and 2.");
    expect(invokeMock).not.toHaveBeenCalled();
  });
});

describe("searchConversationIds", () => {
  beforeEach(() => invokeMock.mockReset());

  it("sends the query and returns the ids the backend found", async () => {
    invokeMock.mockResolvedValue(["s1", "s2"]);
    expect(await searchConversationIds("jacket")).toEqual(["s1", "s2"]);
    expect(invokeMock).toHaveBeenCalledWith("search_conversation_ids", { query: "jacket" });
  });
});

describe("loadReplyStats", () => {
  beforeEach(() => invokeMock.mockReset());

  it("maps the stored rows to reply stats", async () => {
    invokeMock.mockResolvedValue([
      {
        model_id: "org/model",
        is_dispatch: true,
        created_at: 42,
        time_to_first_token_ms: null,
        total_time_ms: 2000,
        token_count: 20,
        compute: "npu",
      },
    ]);
    expect(await loadReplyStats()).toEqual([
      {
        modelId: "org/model",
        isDispatch: true,
        createdAt: 42,
        timeToFirstTokenMs: null,
        totalTimeMs: 2000,
        tokenCount: 20,
        compute: "npu",
      },
    ]);
    expect(invokeMock).toHaveBeenCalledWith("reply_stat_rows");
  });
});
