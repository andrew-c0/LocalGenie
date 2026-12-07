import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttachedSkill, DispatchTask } from "../types";
import { createDispatchConversation } from "./dispatchCreate";

const create = vi.fn();
vi.mock("../stores/dispatchStore", () => ({
  useDispatchStore: { getState: () => ({ create: (...args: unknown[]) => create(...args) }) },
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
  createdAt: 1,
  startedAt: null,
  finishedAt: null,
};

const skills: AttachedSkill[] = [{ name: "Summaries", body: "1. Summarise" }];

beforeEach(() => {
  vi.clearAllMocks();
  create.mockResolvedValue(task);
  effectiveDispatchStates.mockReturnValue({ read_file: "on" });
  allowedToolNames.mockReturnValue(["read_file"]);
});

describe("createDispatchConversation", () => {
  it("loads the tool settings first, then creates the conversation with the allowed tools and the skills", async () => {
    const result = await createDispatchConversation("Goal", [], skills, null);

    expect(ensureToolsLoaded).toHaveBeenCalledTimes(1);
    expect(effectiveDispatchStates).toHaveBeenCalledWith(["read_file", "web_fetch"], {});
    expect(allowedToolNames).toHaveBeenCalledWith(toolState.tools, { read_file: "on" }, []);
    expect(create).toHaveBeenCalledWith("Goal", ["read_file"], skills, null);
    expect(result).toBe(task);
  });

  it("passes the switched-off tools to the allowed list and switches them off in the session", async () => {
    await createDispatchConversation("Goal", ["web_fetch"], [], null);

    expect(allowedToolNames).toHaveBeenCalledWith(toolState.tools, { read_file: "on" }, [
      "web_fetch",
    ]);
    expect(setChatToolEnabled).toHaveBeenCalledWith("session-1", "web_fetch", false);
  });

  it("writes no switches when no tool is switched off", async () => {
    await createDispatchConversation("Goal", [], [], null);
    expect(setChatToolEnabled).not.toHaveBeenCalled();
  });

  it("rejects with the store's reason and writes no switches when the conversation is not created", async () => {
    create.mockRejectedValue(new Error("database locked"));
    await expect(createDispatchConversation("Goal", ["web_fetch"], [], null)).rejects.toThrow(
      "database locked",
    );
    expect(setChatToolEnabled).not.toHaveBeenCalled();
  });
});
