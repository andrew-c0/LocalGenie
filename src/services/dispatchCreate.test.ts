import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttachedSkill, DispatchMemory, DispatchTask } from "../types";
import { createDispatchConversation } from "./dispatchCreate";

const create = vi.fn();
vi.mock("../stores/dispatchStore", () => ({
  useDispatchStore: { getState: () => ({ create: (...args: unknown[]) => create(...args) }) },
}));

/** The memory store the conversation reads: the global switch and the entries. Each test sets them. */
const memoryState: { enabled: boolean; memories: DispatchMemory[] } = {
  enabled: true,
  memories: [],
};
vi.mock("../stores/dispatchMemoryStore", () => ({
  useDispatchMemoryStore: { getState: () => memoryState },
}));

const setChatToolEnabled = vi.fn();
const toolState = {
  tools: [{ name: "read_file" }, { name: "web_fetch" }],
  dispatchStates: {},
  setChatToolEnabled,
};
vi.mock("../stores/toolStore", () => ({
  useToolStore: { getState: () => toolState },
}));

const ensureToolsLoaded = vi.fn();
vi.mock("./toolLoop", () => ({
  ensureToolsLoaded: () => ensureToolsLoaded(),
}));

const allowedToolNames = vi.fn();
const effectiveDispatchStates = vi.fn();
vi.mock("../utils/dispatchTools", () => ({
  allowedToolNames: (...args: unknown[]) => allowedToolNames(...args),
  effectiveDispatchStates: (...args: unknown[]) => effectiveDispatchStates(...args),
}));

const task: DispatchTask = {
  id: "task-1",
  sessionId: "session-1",
  goal: "Goal",
  scheduleId: null,
  status: "queued",
  allowedTools: [],
  limits: { maxSteps: 10, maxMinutes: 10 },
  notes: "",
  report: null,
  error: null,
  steps: 0,
  skills: [],
  useMemory: true,
  memory: [],
  createdAt: 1,
  startedAt: null,
  finishedAt: null,
};

const skills: AttachedSkill[] = [{ name: "Summaries", body: "1. Summarise" }];

function entry(id: string, content: string, status: DispatchMemory["status"]): DispatchMemory {
  return { id, content, status, sourceTaskId: null, createdAt: 1, updatedAt: 1 };
}

beforeEach(() => {
  vi.clearAllMocks();
  create.mockResolvedValue(task);
  effectiveDispatchStates.mockReturnValue({ read_file: "on" });
  allowedToolNames.mockReturnValue(["read_file"]);
  memoryState.enabled = true;
  memoryState.memories = [
    entry("m1", "Lives in Lisbon", "active"),
    entry("m2", "Prefers short answers", "active"),
    entry("m3", "Maybe likes tea", "suggested"),
  ];
});

describe("createDispatchConversation", () => {
  it("loads the tool settings first, then creates the conversation with the allowed tools and the skills", async () => {
    const result = await createDispatchConversation("Goal", [], skills, null, true);

    expect(ensureToolsLoaded).toHaveBeenCalledTimes(1);
    expect(effectiveDispatchStates).toHaveBeenCalledWith(["read_file", "web_fetch"], {});
    expect(allowedToolNames).toHaveBeenCalledWith(toolState.tools, { read_file: "on" }, []);
    expect(create).toHaveBeenCalledWith({
      goal: "Goal",
      allowedTools: ["read_file"],
      skills,
      scheduleId: null,
      memory: ["Lives in Lisbon", "Prefers short answers"],
      useMemory: true,
    });
    expect(result).toBe(task);
  });

  it("passes the switched-off tools to the allowed list and switches them off in the session", async () => {
    await createDispatchConversation("Goal", ["web_fetch"], [], null, true);

    expect(allowedToolNames).toHaveBeenCalledWith(toolState.tools, { read_file: "on" }, [
      "web_fetch",
    ]);
    expect(setChatToolEnabled).toHaveBeenCalledWith("session-1", "web_fetch", false);
  });

  it("writes no switches when no tool is switched off", async () => {
    await createDispatchConversation("Goal", [], [], null, true);
    expect(setChatToolEnabled).not.toHaveBeenCalled();
  });

  it("rejects with the store's reason and writes no switches when the conversation is not created", async () => {
    create.mockRejectedValue(new Error("database locked"));
    await expect(createDispatchConversation("Goal", ["web_fetch"], [], null, true)).rejects.toThrow(
      "database locked",
    );
    expect(setChatToolEnabled).not.toHaveBeenCalled();
  });

  it("takes no memory when the global switch is off, and records that it does not use memory", async () => {
    memoryState.enabled = false;
    await createDispatchConversation("Goal", [], [], null, true);

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ memory: [], useMemory: false }));
  });

  it("takes no memory when the schedule does not use it", async () => {
    await createDispatchConversation("Goal", [], [], "schedule-1", false);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ scheduleId: "schedule-1", memory: [], useMemory: false }),
    );
  });
});
