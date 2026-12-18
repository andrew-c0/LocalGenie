import { beforeEach, describe, expect, it, vi } from "vitest";
import { messagesOf, useChatStore } from "../stores/chatStore";
import { useToolApprovalStore } from "../stores/toolApprovalStore";
import { useToolStore } from "../stores/toolStore";
import type {
  AttachmentRef,
  CapabilityEntry,
  ChatToolCall,
  Message,
  ToolResult,
  ToolSpec,
} from "../types";
import { ASK_USER_SPEC, GENERATE_IMAGE_SPEC, GENERATE_IMAGE_TOOL } from "../utils/appTools";
import { ASK_NOT_RUN_TEXT, ASK_SENT_TEXT } from "../utils/askUser";
import { offOutcome, TOOL_TEXT } from "../utils/toolLoop";

const executeTool = vi.fn();
vi.mock("./tools", () => ({
  executeTool: (
    name: string,
    args: string,
    folders: string[],
    sources: string[] | null,
    resultMaxChars?: number,
    renderPages?: boolean,
    ignoreRobots?: boolean,
  ) => executeTool(name, args, folders, sources, resultMaxChars, renderPages, ignoreRobots),
  listTools: () => Promise.resolve([]),
  listSearchSources: () => Promise.resolve([]),
}));

vi.mock("./toolSettings", () => ({
  loadAllowedFolders: () => Promise.resolve([]),
  loadRenderPages: () => Promise.resolve(true),
  loadSearchSourceIds: () => Promise.resolve([]),
  loadToolStates: () => Promise.resolve({}),
  saveAllowedFolders: () => Promise.resolve(),
  saveSearchSourceIds: () => Promise.resolve(),
  saveToolState: () => Promise.resolve(),
}));

const addToolGrant = vi.fn();
vi.mock("./toolGrants", () => ({
  addToolGrant: (grant: unknown) => addToolGrant(grant),
  listToolGrants: () => Promise.resolve([]),
  removeToolGrant: () => Promise.resolve(),
}));

const saveMessage = vi.fn();
vi.mock("./database", () => ({
  saveMessage: (sessionId: string, message: Message) => saveMessage(sessionId, message),
}));

const streamReply = vi.fn();
vi.mock("./chatRun", () => ({
  streamReply: (...args: unknown[]) => streamReply(...args),
}));

const loadModelCapabilities = vi.fn();
vi.mock("./models", () => ({
  loadModelCapabilities: (modelName: string) => loadModelCapabilities(modelName),
}));

// The history of a tool image reads the file again: the file is always there in these tests.
vi.mock("./system", () => ({
  fileExists: () => Promise.resolve(true),
}));

vi.mock("./attachments", () => ({
  readAttachment: (path: string) =>
    Promise.resolve({
      kind: "image",
      name: "a.png",
      size: 10,
      path,
      mime: "image/png",
      data: "DATA",
      text: null,
    }),
}));

const toastInfo = vi.fn();
vi.mock("../utils/toast", () => ({
  toast: {
    info: (title: string, body?: string) => toastInfo(title, body),
    error: vi.fn(),
    success: vi.fn(),
  },
}));

import type { ModelRun } from "./chatRun";
import {
  abortToolLoop,
  beginToolRun,
  runCallsInOrder,
  runToolRounds,
  toolsForRun,
} from "./toolLoop";

const CHAT = "chat-1";

const specs: ToolSpec[] = [
  {
    id: "list_directory",
    name: "list_directory",
    description: "List a folder.",
    parameters: { type: "object" },
    risk: "read",
    source: "native",
  },
  {
    id: "read_text_file",
    name: "read_text_file",
    description: "Read a text file.",
    parameters: { type: "object" },
    risk: "read",
    source: "native",
  },
];

const run: ModelRun = {
  modelId: "model",
  settings: {},
  load: {},
  systemBlocks: [],
  contextWindow: null,
};

const okResult: ToolResult = { ok: true, content: "a.txt", truncated: false, durationMs: 5 };

const FETCH_SPEC: ToolSpec = {
  id: "web_fetch",
  name: "web_fetch",
  description: "Fetch a page.",
  parameters: { type: "object" },
  risk: "network",
  source: "native",
};

/** A `web_fetch` call of one URL. */
function fetchCall(id: string, url: string): ChatToolCall {
  return { id, name: "web_fetch", arguments: JSON.stringify({ url }) };
}

/** A call to `name` with a path argument. */
function call(id: string, name = "list_directory", path = "C:\\notes"): ChatToolCall {
  return { id, name, arguments: JSON.stringify({ path }) };
}

/** A chat whose last reply made `calls` and has no results yet. The prompt carries `attachments` when given. */
function seedChat(calls: ChatToolCall[], attachments?: AttachmentRef[]): void {
  const prompt: Message = {
    id: "user-1",
    role: "user",
    content: "list my notes",
    timestamp: 1,
    ...(attachments ? { attachments } : {}),
  };
  const reply: Message = {
    id: "reply-0",
    role: "assistant",
    content: "Let me check.",
    timestamp: 2,
    toolCalls: calls,
  };
  useChatStore.setState({
    sessions: [
      {
        id: CHAT,
        title: "Chat",
        messages: [prompt, reply],
        contextChars: 0,

        messagesLoaded: true,
        messageCount: 0,
        hasFiles: false,
        latestReply: "",
        latestModelId: null,
        createdAt: 1,
        updatedAt: 1,
        pinned: false,
      },
    ],
    activeSessionId: CHAT,
    isStreaming: true,
    activeStream: { streamId: "stream-0", sessionId: CHAT },
  });
}

/** The replies the fake `streamReply` writes, one per request, in order. Calls are stored as the hook stores them. */
let replies: { text?: string; calls?: ChatToolCall[] }[] = [];

function queueReplies(...next: { text?: string; calls?: ChatToolCall[] }[]): void {
  replies = [...next];
}

function toolRows(): Message[] {
  return messagesOf(CHAT).filter((m) => m.role === "tool");
}

async function firstPendingApprovalId(): Promise<string> {
  await vi.waitFor(() => expect(useToolApprovalStore.getState().pending).toHaveLength(1));
  return useToolApprovalStore.getState().pending[0].request.id;
}

beforeEach(() => {
  vi.clearAllMocks();
  replies = [];
  beginToolRun(CHAT);
  executeTool.mockResolvedValue(okResult);
  saveMessage.mockResolvedValue(undefined);
  addToolGrant.mockResolvedValue(undefined);
  loadModelCapabilities.mockResolvedValue([]);
  streamReply.mockImplementation(async (sessionId: string) => {
    const next = replies.shift() ?? { text: "Done." };
    const reply: Message = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: next.text ?? "",
      timestamp: Date.now(),
      toolCalls: next.calls,
    };
    useChatStore.getState().addMessage(sessionId, reply);
    return null;
  });
  useToolStore.setState({
    tools: specs,
    states: {},
    allowedFolders: ["C:\\notes"],
    searchSources: [],
    enabledSearchSources: [],
    chatGrants: {},
    chatDisabled: {},
    renderPages: true,
    loaded: true,
  });
  useToolApprovalStore.setState({ pending: [] });
});

describe("runToolRounds", () => {
  it("passes the saved read-pages setting to every call, off as well as on", async () => {
    const fetchSpec: ToolSpec = {
      id: "web_fetch",
      name: "web_fetch",
      description: "Fetch a page.",
      parameters: { type: "object" },
      risk: "network",
      source: "native",
    };
    useToolStore.setState({
      tools: [...specs, fetchSpec],
      states: { web_fetch: "on" },
      renderPages: false,
    });
    seedChat([call("c1", "web_fetch")]);
    queueReplies({ text: "Done." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(executeTool.mock.calls[0][5]).toBe(false);

    executeTool.mockClear();
    useToolStore.setState({ renderPages: true });
    seedChat([call("c2", "web_fetch")]);
    queueReplies({ text: "Done again." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool.mock.calls[0][5]).toBe(true);
  });

  it("never sends the robots flag for a chat web_fetch, so a chat keeps the backend's robots.txt check", async () => {
    useToolStore.setState({
      tools: [
        ...specs,
        {
          id: "web_fetch",
          name: "web_fetch",
          description: "Fetch a page.",
          parameters: { type: "object" },
          risk: "network",
          source: "native",
        },
      ],
      states: { web_fetch: "on" },
    });
    seedChat([call("c1", "web_fetch")]);
    queueReplies({ text: "Done." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(executeTool.mock.calls[0][6]).toBeUndefined();
  });

  it("runs an on tool, stores its row, and asks the model again with tools", async () => {
    seedChat([call("c1")]);
    useToolStore.setState({ states: { list_directory: "on" } });
    queueReplies({ text: "Here are the files." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    // A chat sends no result budget: the fifth argument is undefined, so the backend default applies. The sixth is the saved render setting (on here). A chat sends no robots flag.
    expect(executeTool).toHaveBeenCalledWith(
      "list_directory",
      call("c1").arguments,
      ["C:\\notes"],
      [],
      undefined,
      true,
      undefined,
    );
    expect(toolRows()).toHaveLength(1);
    expect(toolRows()[0]).toMatchObject({
      content: "a.txt",
      toolRecord: { callId: "c1", status: "ok", approval: "auto", durationMs: 5, truncated: false },
    });
    expect(saveMessage).toHaveBeenCalledWith(CHAT, expect.objectContaining({ role: "tool" }));
    expect(streamReply).toHaveBeenCalledTimes(1);
    expect(streamReply.mock.calls[0][3]).toEqual([
      expect.objectContaining({ function: expect.objectContaining({ name: "list_directory" }) }),
    ]);
    const messages = messagesOf(CHAT);
    expect(messages[messages.length - 1].content).toBe("Here are the files.");
  });

  it("does not ask the user for an ask tool that the user denies", async () => {
    seedChat([call("c1", "read_text_file", "C:\\notes\\a.txt")]);
    useToolStore.setState({ states: { read_text_file: "ask" } });
    queueReplies({ text: "I could not read it." });

    const finished = runToolRounds(CHAT, run);
    const approvalId = await firstPendingApprovalId();
    useToolApprovalStore.getState().resolveApproval(approvalId, "deny");

    await expect(finished).resolves.toBeNull();
    expect(executeTool).not.toHaveBeenCalled();
    expect(toolRows()[0]).toMatchObject({
      content: TOOL_TEXT.denied,
      toolRecord: { status: "denied", approval: "once" },
    });
    expect(streamReply.mock.calls[0][3]).toEqual([expect.anything()]);
  });

  it("runs an ask tool once the chat is allowed, and the second call needs no prompt", async () => {
    seedChat([
      call("c1", "read_text_file", "C:\\notes\\a.txt"),
      call("c2", "read_text_file", "C:\\notes\\b.txt"),
    ]);
    useToolStore.setState({ states: { read_text_file: "ask" } });
    queueReplies({ text: "Both read." });

    const finished = runToolRounds(CHAT, run);
    const approvalId = await firstPendingApprovalId();
    useToolApprovalStore.getState().resolveApproval(approvalId, "chat");

    await vi.waitFor(() => expect(executeTool).toHaveBeenCalledTimes(2));
    expect(useToolApprovalStore.getState().pending).toEqual([]);
    await expect(finished).resolves.toBeNull();

    expect(useToolStore.getState().grantsOf(CHAT)).toEqual([
      expect.objectContaining({ toolName: "read_text_file", target: "C:\\notes" }),
    ]);
    expect(addToolGrant).toHaveBeenCalledWith({
      sessionId: CHAT,
      toolName: "read_text_file",
      target: "C:\\notes",
    });
    expect(toolRows().map((row) => row.toolRecord?.approval)).toEqual(["chat", "chat"]);
  });

  it("a chat grant for a host covers the other pages of that host, and another host asks again", async () => {
    useToolStore.setState({ tools: [...specs, FETCH_SPEC], states: { web_fetch: "ask" } });
    seedChat([fetchCall("c1", "https://docs.example.com/a")]);
    queueReplies(
      { calls: [fetchCall("c2", "https://docs.example.com/b")] },
      { calls: [fetchCall("c3", "https://other.example.com/x")] },
      { text: "Done." },
    );

    const finished = runToolRounds(CHAT, run);
    useToolApprovalStore.getState().resolveApproval(await firstPendingApprovalId(), "chat");
    await vi.waitFor(() => expect(executeTool).toHaveBeenCalledTimes(2));

    useToolApprovalStore.getState().resolveApproval(await firstPendingApprovalId(), "deny");
    await expect(finished).resolves.toBeNull();

    expect(executeTool).toHaveBeenCalledTimes(2);
    expect(useToolStore.getState().grantsOf(CHAT)).toEqual([
      expect.objectContaining({ toolName: "web_fetch", target: "docs.example.com" }),
    ]);
    expect(toolRows().map((row) => row.toolRecord?.approval)).toEqual(["chat", "chat", "once"]);
    expect(toolRows()[2]).toMatchObject({ content: TOOL_TEXT.denied });
  });

  it("a call that cannot be scoped runs once for the chat and stores no grant", async () => {
    useToolStore.setState({ tools: [...specs, FETCH_SPEC], states: { web_fetch: "ask" } });
    seedChat([fetchCall("c1", "not a url")]);
    queueReplies({ text: "Fetched." });

    const finished = runToolRounds(CHAT, run);
    useToolApprovalStore.getState().resolveApproval(await firstPendingApprovalId(), "chat");

    await expect(finished).resolves.toBeNull();
    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(useToolStore.getState().grantsOf(CHAT)).toEqual([]);
    expect(addToolGrant).not.toHaveBeenCalled();
    expect(toolRows()[0]?.toolRecord?.approval).toBe("once");
  });

  it("a timeout decision ends the call as not run, with the timeout text", async () => {
    seedChat([call("c1", "read_text_file", "C:\\notes\\a.txt")]);
    useToolStore.setState({ states: { read_text_file: "ask" } });
    queueReplies({ text: "I could not read it." });

    const finished = runToolRounds(CHAT, run);
    useToolApprovalStore.getState().resolveApproval(await firstPendingApprovalId(), "timeout");

    await expect(finished).resolves.toBeNull();
    expect(executeTool).not.toHaveBeenCalled();
    expect(toolRows()[0]).toMatchObject({
      content: TOOL_TEXT.timedOut,
      toolRecord: { status: "denied" },
    });
  });

  it("answers an off tool with the off text and never runs it", async () => {
    seedChat([call("c1", "read_text_file")]);
    queueReplies({ text: "That tool is off." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).not.toHaveBeenCalled();
    expect(useToolApprovalStore.getState().pending).toEqual([]);
    expect(toolRows()[0]).toMatchObject({
      content: "This tool is turned off.",
      toolRecord: { status: "denied", approval: "once" },
    });
    expect(streamReply.mock.calls[0][3]).toBeUndefined();
  });

  it("answers a tool switched off for this chat with the off text, and never runs it", async () => {
    useToolStore.setState({
      states: { list_directory: "on" },
      chatDisabled: { [CHAT]: ["list_directory"] },
    });
    seedChat([call("c1", "list_directory")]);
    queueReplies({ text: "That tool is off here." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).not.toHaveBeenCalled();
    expect(toolRows()[0]).toMatchObject({
      content: TOOL_TEXT.off,
      toolRecord: { status: "denied", approval: "once" },
    });
  });

  it("still runs a tool that is switched off in another chat", async () => {
    useToolStore.setState({
      states: { list_directory: "on" },
      chatDisabled: { "other-chat": ["list_directory"] },
    });
    seedChat([call("c1", "list_directory")]);
    queueReplies({ text: "Listed." });

    await runToolRounds(CHAT, run);

    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(toolRows()[0]).toMatchObject({ toolRecord: { status: "ok" } });
  });

  it("answers an unknown tool with an error row and runs nothing", async () => {
    seedChat([call("c1", "delete_everything")]);
    useToolStore.setState({ states: { list_directory: "on" } });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).not.toHaveBeenCalled();
    expect(toolRows()[0]).toMatchObject({
      content: "Unknown tool: delete_everything",
      toolRecord: { callId: "c1", status: "error" },
    });
  });

  it("runs four of five calls in a round and answers the fifth as skipped", async () => {
    seedChat([call("c1"), call("c2"), call("c3"), call("c4"), call("c5")]);
    useToolStore.setState({ states: { list_directory: "on" } });
    queueReplies({ text: "Done." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).toHaveBeenCalledTimes(4);
    const rows = toolRows();
    expect(rows.map((row) => row.toolRecord?.callId)).toEqual(["c1", "c2", "c3", "c4", "c5"]);
    expect(rows[4]).toMatchObject({
      content: TOOL_TEXT.skipped,
      toolRecord: { status: "denied" },
    });
  });

  it("stops after five rounds, and the sixth request offers no tools", async () => {
    seedChat([call("c0")]);
    useToolStore.setState({ states: { list_directory: "on" } });
    queueReplies(
      { calls: [call("c1")] },
      { calls: [call("c2")] },
      { calls: [call("c3")] },
      { calls: [call("c4")] },
      { calls: [call("c5")] },
    );

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).toHaveBeenCalledTimes(5);
    expect(streamReply).toHaveBeenCalledTimes(5);
    const toolsPerRequest = streamReply.mock.calls.map((args) => args[3]);
    expect(toolsPerRequest.slice(0, 4).every((tools) => Array.isArray(tools))).toBe(true);
    expect(toolsPerRequest[4]).toBeUndefined();
    expect(toastInfo).toHaveBeenCalledTimes(1);
    expect(toastInfo).toHaveBeenCalledWith("Tool limit reached", expect.any(String));
    expect(useChatStore.getState().isStreaming).toBe(false);
  });

  it("stops at a user's stop during an approval, and cancels that call", async () => {
    seedChat([call("c1", "read_text_file", "C:\\notes\\a.txt"), call("c2")]);
    useToolStore.setState({ states: { read_text_file: "ask", list_directory: "on" } });

    const finished = runToolRounds(CHAT, run);
    await firstPendingApprovalId();
    abortToolLoop(CHAT);

    await expect(finished).resolves.toBeNull();
    expect(executeTool).not.toHaveBeenCalled();
    expect(streamReply).not.toHaveBeenCalled();
    expect(useToolApprovalStore.getState().pending).toEqual([]);
    expect(toolRows()[0]).toMatchObject({
      content: TOOL_TEXT.cancelled,
      toolRecord: { callId: "c1", status: "cancelled" },
    });
    expect(toolRows()).toHaveLength(2);
    expect(useChatStore.getState().isStreaming).toBe(false);
    expect(useChatStore.getState().activeStream).toBeNull();
  });

  it("turns a thrown tool error into an error row", async () => {
    seedChat([call("c1")]);
    useToolStore.setState({ states: { list_directory: "on" } });
    executeTool.mockRejectedValue(new Error("disk gone"));

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(toolRows()[0]).toMatchObject({
      content: "disk gone",
      toolRecord: { status: "error", approval: "auto" },
    });
  });

  it("returns a failure from the next request, and clears streaming", async () => {
    seedChat([call("c1")]);
    useToolStore.setState({ states: { list_directory: "on" } });
    streamReply.mockResolvedValueOnce({ error: "server down" });

    await expect(runToolRounds(CHAT, run)).resolves.toEqual({ error: "server down" });
    expect(useChatStore.getState().isStreaming).toBe(false);
    expect(useChatStore.getState().activeStream).toBeNull();
  });

  it("does nothing when the last reply made no calls", async () => {
    useChatStore.setState({
      sessions: [
        {
          id: CHAT,
          title: "Chat",
          messages: [{ id: "reply", role: "assistant", content: "Hi", timestamp: 1 }],
          contextChars: 0,

          messagesLoaded: true,
          messageCount: 0,
          hasFiles: false,
          latestReply: "",
          latestModelId: null,
          createdAt: 1,
          updatedAt: 1,
          pinned: false,
        },
      ],
      isStreaming: true,
      activeStream: { streamId: "stream-0", sessionId: CHAT },
    });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();
    expect(streamReply).not.toHaveBeenCalled();
    expect(useChatStore.getState().isStreaming).toBe(false);
  });
});

describe("runCallsInOrder", () => {
  const BATCH_CHAT = "batch-chat";
  const batch = [call("b1"), call("b2"), call("b3")];

  beforeEach(() => {
    useChatStore.setState({
      sessions: [
        {
          id: BATCH_CHAT,
          title: "Batch",
          messages: [],
          contextChars: 0,

          messagesLoaded: true,
          messageCount: 0,
          hasFiles: false,
          latestReply: "",
          latestModelId: null,
          createdAt: 1,
          updatedAt: 1,
          pinned: false,
        },
      ],
    });
  });

  it("runs every call in order and writes one row per call", async () => {
    const seen: string[] = [];
    const end = await runCallsInOrder(
      BATCH_CHAT,
      batch,
      () => false,
      async (item) => {
        seen.push(item.id);
        return { outcome: offOutcome() };
      },
    );
    expect(end).toEqual({ kind: "completed" });
    expect(seen).toEqual(["b1", "b2", "b3"]);
    expect(messagesOf(BATCH_CHAT)).toHaveLength(3);
  });

  it("checks the stop before each call, so a stop leaves the rest unanswered", async () => {
    let stopped = false;
    const seen: string[] = [];
    const end = await runCallsInOrder(
      BATCH_CHAT,
      batch,
      () => stopped,
      async (item) => {
        seen.push(item.id);
        stopped = true;
        return { outcome: offOutcome() };
      },
    );
    expect(end).toEqual({ kind: "stopped" });
    expect(seen).toEqual(["b1"]);
    expect(messagesOf(BATCH_CHAT)).toHaveLength(1);
  });

  it("ends the batch after the row of a call that halts it", async () => {
    const seen: string[] = [];
    const end = await runCallsInOrder(
      BATCH_CHAT,
      batch,
      () => false,
      async (item) => {
        seen.push(item.id);
        return {
          outcome: offOutcome(),
          halt: item.id === "b2" ? { kind: "failed", reason: "too many errors" } : null,
        };
      },
    );
    expect(end).toEqual({ kind: "halted", halt: { kind: "failed", reason: "too many errors" } });
    expect(seen).toEqual(["b1", "b2"]);
    expect(messagesOf(BATCH_CHAT)).toHaveLength(2);
  });
});

describe("toolsForRun", () => {
  it("offers a Playground tool the user switched on, even when no model for it is installed", async () => {
    useToolStore.setState({
      tools: [...specs, GENERATE_IMAGE_SPEC],
      states: { [GENERATE_IMAGE_TOOL]: "on" },
    });
    const offered = await toolsForRun(CHAT, run);
    expect(offered?.map((tool) => tool.function.name)).toEqual([GENERATE_IMAGE_TOOL]);
  });

  it("offers nothing when every tool is off", async () => {
    useToolStore.setState({ states: { list_directory: "off" } });
    await expect(toolsForRun(CHAT, run)).resolves.toBeUndefined();
  });

  it("offers the tools that are not off", async () => {
    useToolStore.setState({ states: { list_directory: "on", read_text_file: "ask" } });
    const offered = await toolsForRun(CHAT, run);
    expect(offered?.map((tool) => tool.function.name)).toEqual([
      "list_directory",
      "read_text_file",
    ]);
  });

  it("omits a tool switched off for this chat, and keeps it for other chats", async () => {
    useToolStore.setState({
      states: { list_directory: "on", read_text_file: "ask" },
      chatDisabled: { [CHAT]: ["list_directory"] },
    });
    const offered = await toolsForRun(CHAT, run);
    expect(offered?.map((tool) => tool.function.name)).toEqual(["read_text_file"]);
    const other = await toolsForRun("other-chat", run);
    expect(other?.map((tool) => tool.function.name)).toEqual(["list_directory", "read_text_file"]);
  });

  it("offers nothing when every tool is switched off for this chat", async () => {
    useToolStore.setState({
      states: { list_directory: "on" },
      chatDisabled: { [CHAT]: ["list_directory"] },
    });
    await expect(toolsForRun(CHAT, run)).resolves.toBeUndefined();
  });

  it("offers nothing when the model's scan says it does not call tools", async () => {
    useToolStore.setState({ states: { list_directory: "on" } });
    const scan: CapabilityEntry[] = [
      { key: "toolCalls", status: "rejected", detail: null, probedAt: 1, stale: false },
    ];
    loadModelCapabilities.mockResolvedValue(scan);
    await expect(toolsForRun(CHAT, run)).resolves.toBeUndefined();
  });

  it("offers tools when the scan is unknown or cannot be read", async () => {
    useToolStore.setState({ states: { list_directory: "on" } });
    loadModelCapabilities.mockRejectedValue(new Error("no scan"));
    await expect(toolsForRun(CHAT, run)).resolves.toHaveLength(1);
  });

  it("tells the file tools the allowed folders", async () => {
    useToolStore.setState({ states: { list_directory: "on" }, allowedFolders: ["C:\\notes"] });
    const offered = await toolsForRun(CHAT, run);
    expect(offered?.[0].function.description).toBe(
      "List a folder. Allowed folders: C:\\notes. Always use full paths inside these folders.",
    );
  });
});

describe("image results", () => {
  const picture: ToolResult = {
    ok: true,
    content: "Image a.png (640x480)",
    truncated: false,
    durationMs: 3,
    attachment: { path: "C:\\notes\\a.png", name: "a.png", mime: "image/png" },
  };
  const visionWorks: CapabilityEntry = {
    key: "vision",
    status: "works",
    detail: null,
    probedAt: 1,
    stale: false,
  };

  beforeEach(() => {
    const readImageSpec: ToolSpec = {
      id: "read_image",
      name: "read_image",
      description: "Read an image.",
      parameters: { type: "object" },
      risk: "read",
      source: "native",
    };
    useToolStore.setState({ tools: [...specs, readImageSpec], states: { read_image: "on" } });
    seedChat([call("c1", "read_image", "C:\\notes\\a.png")]);
    executeTool.mockResolvedValue(picture);
  });

  it("keeps the image on the tool row when the model's scan confirms vision", async () => {
    loadModelCapabilities.mockResolvedValue([visionWorks]);
    queueReplies({ text: "A cat." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(loadModelCapabilities).toHaveBeenCalledWith("model");
    expect(toolRows()[0]).toMatchObject({
      content: "Image a.png (640x480)",
      toolRecord: { status: "ok" },
      attachments: [
        expect.objectContaining({ kind: "image", name: "a.png", path: "C:\\notes\\a.png" }),
      ],
    });
  });

  it("turns the image into a failed result when the scan does not confirm vision", async () => {
    loadModelCapabilities.mockResolvedValue([]);
    queueReplies({ text: "I cannot see it." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(toolRows()[0]).toMatchObject({
      content: TOOL_TEXT.noVision,
      toolRecord: { status: "error" },
    });
    expect(toolRows()[0].attachments).toBeUndefined();
  });

  it("refuses the image when no model is loaded, without reading the scan", async () => {
    queueReplies({ text: "No picture." });

    await expect(runToolRounds(CHAT, { ...run, modelId: null })).resolves.toBeNull();

    expect(loadModelCapabilities).not.toHaveBeenCalled();
    expect(toolRows()[0]).toMatchObject({ content: TOOL_TEXT.noVision });
  });

  it("keeps a result without an image as it is, even when the model's scan does not confirm vision", async () => {
    loadModelCapabilities.mockResolvedValue([]);
    executeTool.mockResolvedValue(okResult);
    queueReplies({ text: "Listed." });

    await runToolRounds(CHAT, run);

    expect(toolRows()[0]).toMatchObject({
      content: "a.txt",
      toolRecord: { status: "ok" },
    });
    expect(toolRows()[0].attachments).toBeUndefined();
  });
});

describe("read_image of a picture in the conversation", () => {
  const CHAT_PICTURE = "C:\\chat\\a.png";
  const picture: AttachmentRef = {
    id: "att-1",
    kind: "image",
    name: "a.png",
    size: 10,
    path: CHAT_PICTURE,
  };
  const visionWorks: CapabilityEntry = {
    key: "vision",
    status: "works",
    detail: null,
    probedAt: 1,
    stale: false,
  };

  beforeEach(() => {
    const readImageSpec: ToolSpec = {
      id: "read_image",
      name: "read_image",
      description: "Read an image.",
      parameters: { type: "object" },
      risk: "read",
      source: "native",
    };
    useToolStore.setState({ tools: [...specs, readImageSpec], states: { read_image: "on" } });
    executeTool.mockResolvedValue({
      ok: true,
      content: "from the backend",
      truncated: false,
      durationMs: 1,
    });
  });

  it("reads the picture from its stored path, without the backend, and keeps it for the model", async () => {
    loadModelCapabilities.mockResolvedValue([visionWorks]);
    seedChat([call("c1", "read_image", "a.png")], [picture]);
    queueReplies({ text: "A cat." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).not.toHaveBeenCalled();
    expect(toolRows()[0]).toMatchObject({
      content: "Image a.png, image/png, 10 B. It is attached below.",
      toolRecord: { status: "ok" },
      attachments: [expect.objectContaining({ kind: "image", name: "a.png", path: CHAT_PICTURE })],
    });
  });

  it("still applies the vision gate to the conversation's picture", async () => {
    loadModelCapabilities.mockResolvedValue([]);
    seedChat([call("c1", "read_image", CHAT_PICTURE)], [picture]);
    queueReplies({ text: "I cannot see it." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).not.toHaveBeenCalled();
    expect(toolRows()[0]).toMatchObject({
      content: TOOL_TEXT.noVision,
      toolRecord: { status: "error" },
    });
    expect(toolRows()[0].attachments).toBeUndefined();
  });

  it("sends a path that is not in the conversation to the backend", async () => {
    loadModelCapabilities.mockResolvedValue([visionWorks]);
    seedChat([call("c1", "read_image", "C:\\other\\b.png")], [picture]);
    queueReplies({ text: "Read it." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(executeTool.mock.calls[0][0]).toBe("read_image");
    expect(executeTool.mock.calls[0][1]).toBe(
      call("c1", "read_image", "C:\\other\\b.png").arguments,
    );
  });
});

describe("web_search sources", () => {
  const search: ToolSpec = {
    id: "web_search",
    name: "web_search",
    description: "Search public sources.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        source: { type: "string", enum: ["wikipedia", "hacker_news"], description: "Source." },
      },
      required: ["query"],
    },
    risk: "network",
    source: "native",
  };
  const sources = [
    { id: "wikipedia", label: "Wikipedia", host: "en.wikipedia.org", description: "Facts." },
    { id: "hacker_news", label: "Hacker News", host: "hn.algolia.com", description: "Tech." },
  ];

  /** A web_search call for the query "rust". */
  function searchCall(id: string): ChatToolCall {
    return { id, name: "web_search", arguments: JSON.stringify({ query: "rust" }) };
  }

  /** A store with web_search on and the given sources turned on. */
  function searchOn(enabled: string[]): void {
    useToolStore.setState({
      tools: [...specs, search],
      states: { web_search: "on" },
      searchSources: sources,
      enabledSearchSources: enabled,
    });
  }

  it("offers web_search narrowed to the turned-on sources", async () => {
    searchOn(["hacker_news"]);
    const offered = await toolsForRun(CHAT, run);
    const tool = offered?.find((item) => item.function.name === "web_search");
    expect(tool?.function.parameters).toMatchObject({
      properties: { source: { enum: ["hacker_news"] } },
    });
  });

  it("does not offer web_search when no source is turned on, even when it is on", async () => {
    searchOn([]);
    await expect(toolsForRun(CHAT, run)).resolves.toBeUndefined();
  });

  it("passes the turned-on sources to every call, dropping ids the list no longer has", async () => {
    searchOn(["hacker_news", "gone"]);
    seedChat([searchCall("c1")]);
    queueReplies({ text: "Done." });

    await runToolRounds(CHAT, run);

    expect(executeTool).toHaveBeenCalledWith(
      "web_search",
      searchCall("c1").arguments,
      ["C:\\notes"],
      ["hacker_news"],
      undefined,
      true,
      undefined,
    );
  });

  it("answers a search call with no source turned on as not available, without running it", async () => {
    searchOn([]);
    seedChat([searchCall("c1")]);
    queueReplies({ text: "Done." });

    await runToolRounds(CHAT, run);

    expect(executeTool).not.toHaveBeenCalled();
    expect(toolRows()[0]).toMatchObject({
      content: TOOL_TEXT.noSource,
      toolRecord: { status: "denied" },
    });
  });
});

describe("a question in a chat", () => {
  const askCall = (
    id: string,
    args: unknown = { question: "Which file?", options: ["a.txt", "b.txt"] },
  ): ChatToolCall => ({
    id,
    name: "ask_user",
    arguments: JSON.stringify(args),
  });

  beforeEach(() => {
    useToolStore.setState({ tools: [...specs, ASK_USER_SPEC] });
  });

  it("ends the reply: no request follows, the question's row says it ran, later calls get not-run rows", async () => {
    seedChat([askCall("c1"), call("c2")]);
    useToolStore.setState({ states: { list_directory: "on", ask_user: "on" } });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(streamReply).not.toHaveBeenCalled();
    expect(executeTool).not.toHaveBeenCalled();
    expect(toolRows()).toHaveLength(2);
    expect(toolRows()[0]).toMatchObject({
      content: ASK_SENT_TEXT,
      toolRecord: { callId: "c1", name: "ask_user", status: "ok" },
    });
    expect(toolRows()[1]).toMatchObject({
      content: ASK_NOT_RUN_TEXT,
      toolRecord: { callId: "c2", status: "denied" },
    });
  });

  it("never asks for approval, even when its state reads Request approval", async () => {
    seedChat([askCall("c1")]);
    useToolStore.setState({ states: { ask_user: "ask" } });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(useToolApprovalStore.getState().pending).toHaveLength(0);
    expect(toolRows()[0]).toMatchObject({ content: ASK_SENT_TEXT, toolRecord: { status: "ok" } });
  });

  it("answers a question switched off for this chat with the off text, and the reply goes on", async () => {
    seedChat([askCall("c1")]);
    useToolStore.setState({ states: { ask_user: "on" }, chatDisabled: { [CHAT]: ["ask_user"] } });
    queueReplies({ text: "Carrying on." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(toolRows()[0]).toMatchObject({
      content: TOOL_TEXT.off,
      toolRecord: { status: "denied" },
    });
    expect(streamReply).toHaveBeenCalledTimes(1);
  });

  it("with bad arguments the call fails, and the model is asked again with the error", async () => {
    seedChat([askCall("c1", { question: "Only one?", options: ["yes"] })]);
    useToolStore.setState({ states: { ask_user: "on" } });
    queueReplies({ text: "Let me try again." });

    await expect(runToolRounds(CHAT, run)).resolves.toBeNull();

    expect(toolRows()[0]).toMatchObject({
      content: expect.stringContaining("Invalid arguments for ask_user"),
      toolRecord: { status: "error" },
    });
    expect(streamReply).toHaveBeenCalledTimes(1);
  });
});

describe("ask_user in a chat's offered tools", () => {
  beforeEach(() => {
    useToolStore.setState({ tools: [...specs, ASK_USER_SPEC] });
  });

  it("offers ask_user when its chat state is On, and leaves it out once switched off for the chat", async () => {
    useToolStore.setState({ states: { ask_user: "on" } });
    expect((await toolsForRun(CHAT, run))?.map((tool) => tool.function.name)).toContain("ask_user");

    useToolStore.getState().setChatToolEnabled(CHAT, "ask_user", false);
    expect((await toolsForRun(CHAT, run))?.map((tool) => tool.function.name) ?? []).not.toContain(
      "ask_user",
    );
  });
});
