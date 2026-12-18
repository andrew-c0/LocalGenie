import { beforeEach, describe, expect, it, vi } from "vitest";
import { useChatStore } from "../stores/chatStore";
import { defaultSettings } from "../stores/modelStore";
import type { ChatSession, Message } from "../types";
import { type ModelRun, streamReply } from "./chatRun";

const chatCompletion = vi.fn();
const saveMessage = vi.fn();

vi.mock("./geniex", () => ({
  chatCompletion: (...args: unknown[]) => chatCompletion(...args),
  serverBaseUrl: () => "http://127.0.0.1:1",
}));

vi.mock("./database", () => ({
  saveMessage: (...args: unknown[]) => saveMessage(...args),
}));

vi.mock("./serverLease", () => ({
  acquireShared: () => Promise.resolve(true),
  releaseShared: () => undefined,
}));

vi.mock("./system", () => ({
  readTextFile: () => Promise.resolve(""),
}));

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

const run: ModelRun = {
  modelId: null,
  settings: defaultSettings,
  load: {},
  systemBlocks: [],
  contextWindow: null,
};

const partialReply: Message = { id: "reply-1", role: "assistant", content: "partly", timestamp: 1 };

/** Lets the pending promise callbacks run. */
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("streamReply when the request fails", () => {
  beforeEach(() => {
    useChatStore.setState({
      sessions: [session("s1")],
      isStreaming: false,
      activeStream: null,
    });
    chatCompletion.mockReset();
    saveMessage.mockReset();
  });

  it("keeps streaming until the partial reply is stored", async () => {
    let finishSave: () => void = () => undefined;
    saveMessage.mockReturnValue(
      new Promise<void>((resolve) => {
        finishSave = resolve;
      }),
    );
    chatCompletion.mockImplementation(async () => {
      useChatStore.getState().addMessage("s1", partialReply);
      throw new Error("boom");
    });

    const pending = streamReply("s1", [], run);
    await settle();

    expect(saveMessage).toHaveBeenCalledWith("s1", partialReply);
    expect(useChatStore.getState().isStreaming).toBe(true);

    finishSave();
    const failure = await pending;

    expect(failure?.reply).toEqual(partialReply);
    expect(useChatStore.getState().isStreaming).toBe(false);
    expect(useChatStore.getState().activeStream).toBeNull();
  });

  it("clears the streaming flag when the partial reply cannot be stored", async () => {
    saveMessage.mockRejectedValue(new Error("disk full"));
    chatCompletion.mockImplementation(async () => {
      useChatStore.getState().addMessage("s1", partialReply);
      throw new Error("boom");
    });

    const failure = await streamReply("s1", [], run);

    expect(failure?.error).toContain("boom");
    expect(useChatStore.getState().isStreaming).toBe(false);
    expect(useChatStore.getState().activeStream).toBeNull();
  });

  it("clears the streaming flag at once when there is no reply to store", async () => {
    chatCompletion.mockRejectedValue(new Error("boom"));

    const failure = await streamReply("s1", [], run);

    expect(failure?.reply).toBeUndefined();
    expect(saveMessage).not.toHaveBeenCalled();
    expect(useChatStore.getState().isStreaming).toBe(false);
  });
});
