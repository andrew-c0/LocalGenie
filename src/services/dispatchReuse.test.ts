import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttachedSkill, DispatchMemory, DispatchTask } from "../types";

const answerPendingCalls = vi.fn();
vi.mock("./toolLoop", () => ({
  answerPendingCalls: (...args: unknown[]) => answerPendingCalls(...args),
}));

const allowedToolsNow = vi.fn();
vi.mock("./dispatchCreate", () => ({
  allowedToolsNow: (...args: unknown[]) => allowedToolsNow(...args),
}));

const refreshSnapshot = vi.fn();
const update = vi.fn();
vi.mock("../stores/dispatchStore", () => ({
  useDispatchStore: { getState: () => ({ refreshSnapshot, update }) },
}));

/** The memory store the refresh reads: the global switch and the entries. Each test sets them. */
const memoryState: { enabled: boolean; memories: DispatchMemory[] } = {
  enabled: true,
  memories: [],
};
vi.mock("../stores/dispatchMemoryStore", () => ({
  useDispatchMemoryStore: { getState: () => memoryState },
}));

function activeEntry(content: string): DispatchMemory {
  return { id: content, content, status: "active", sourceTaskId: null, createdAt: 1, updatedAt: 1 };
}

function suggestedEntry(content: string): DispatchMemory {
  return {
    id: content,
    content,
    status: "suggested",
    sourceTaskId: "t",
    createdAt: 2,
    updatedAt: 2,
  };
}

const clearChatSwitches = vi.fn();
const clearChatGrants = vi.fn();
const clearChatToolSettings = vi.fn();
vi.mock("../stores/toolStore", () => ({
  useToolStore: { getState: () => ({ clearChatSwitches, clearChatGrants, clearChatToolSettings }) },
}));

import { prepareReusedConversation } from "./dispatchReuse";

const task: DispatchTask = {
  id: "task-1",
  sessionId: "session-1",
  goal: "Goal",
  scheduleId: "sched",
  status: "done",
  allowedTools: [],
  limits: { maxSteps: 0, maxMinutes: 0 },
  notes: "old notes",
  report: "old report",
  error: "old error",
  steps: 4,
  skills: [],
  useMemory: true,
  memory: [],
  createdAt: 1,
  startedAt: 2,
  finishedAt: 3,
};

const skills: AttachedSkill[] = [{ name: "Skill a", body: "a steps" }];

beforeEach(() => {
  vi.clearAllMocks();
  memoryState.enabled = true;
  memoryState.memories = [];
  allowedToolsNow.mockResolvedValue(["system_info"]);
  refreshSnapshot.mockResolvedValue(task);
  update.mockResolvedValue(task);
});

describe("prepareReusedConversation", () => {
  it("refreshes the skills and the tool record from the current settings", async () => {
    await prepareReusedConversation(task, skills, true, true);

    expect(allowedToolsNow).toHaveBeenCalledWith([]);
    expect(refreshSnapshot).toHaveBeenCalledWith("task-1", {
      skills,
      allowedTools: ["system_info"],
      memory: [],
      useMemory: true,
    });
  });

  it("refreshes the memory snapshot with the active entries when memory is used", async () => {
    memoryState.memories = [activeEntry("Lives in Lisbon"), suggestedEntry("Maybe likes tea")];
    await prepareReusedConversation(task, skills, true, true);

    expect(refreshSnapshot).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({ memory: ["Lives in Lisbon"], useMemory: true }),
    );
  });

  it("turns memory off for the run when the schedule's switch is off, whatever the conversation had", async () => {
    memoryState.memories = [activeEntry("Lives in Lisbon")];
    await prepareReusedConversation({ ...task, useMemory: true }, skills, true, false);

    expect(refreshSnapshot).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({ memory: [], useMemory: false }),
    );
  });

  it("turns memory on for a kept conversation that was started without it, when the schedule and the global switch are on", async () => {
    memoryState.memories = [activeEntry("Lives in Lisbon")];
    await prepareReusedConversation({ ...task, useMemory: false }, skills, true, true);

    expect(refreshSnapshot).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({ memory: ["Lives in Lisbon"], useMemory: true }),
    );
  });

  it("turns memory off for the run when the global switch is off, even if the schedule's is on", async () => {
    memoryState.enabled = false;
    memoryState.memories = [activeEntry("Lives in Lisbon")];
    await prepareReusedConversation(task, skills, true, true);

    expect(refreshSnapshot).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({ memory: [], useMemory: false }),
    );
  });

  it("clears the conversation's tool switches, so the run starts with the tools the schedule chose", async () => {
    await prepareReusedConversation(task, skills, true, true);

    expect(clearChatSwitches).toHaveBeenCalledWith("session-1");
  });

  it("keeps the conversation's grants, so an approval given for it outlasts the run", async () => {
    await prepareReusedConversation(task, skills, true, true);

    expect(clearChatGrants).not.toHaveBeenCalled();
    expect(clearChatToolSettings).not.toHaveBeenCalled();
  });

  it("keeps the notes, report and error when the earlier runs are used", async () => {
    await prepareReusedConversation(task, skills, true, true);

    expect(update).not.toHaveBeenCalled();
  });

  it("clears the report and error, but keeps the notes, when the earlier runs are not used", async () => {
    await prepareReusedConversation(task, skills, false, true);

    expect(update).toHaveBeenCalledWith("task-1", { report: null, error: null });
    expect(update.mock.calls.flat().some((arg) => JSON.stringify(arg).includes('"notes"'))).toBe(
      false,
    );
  });

  it("answers the calls the app stopped on before anything else is written", async () => {
    await prepareReusedConversation(task, skills, true, true);

    expect(answerPendingCalls).toHaveBeenCalledWith("session-1", expect.anything());
    expect(answerPendingCalls.mock.invocationCallOrder[0]).toBeLessThan(
      refreshSnapshot.mock.invocationCallOrder[0],
    );
  });

  it("rejects when the snapshot cannot be saved, and clears nothing", async () => {
    refreshSnapshot.mockRejectedValue(new Error("save refused"));

    await expect(prepareReusedConversation(task, skills, true, true)).rejects.toThrow(
      "save refused",
    );
    expect(clearChatSwitches).not.toHaveBeenCalled();
  });
});
