import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttachedSkill, DispatchTask } from "../types";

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

const clearChatToolSettings = vi.fn();
vi.mock("../stores/toolStore", () => ({
  useToolStore: { getState: () => ({ clearChatToolSettings }) },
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
  createdAt: 1,
  startedAt: 2,
  finishedAt: 3,
};

const skills: AttachedSkill[] = [{ name: "Skill a", body: "a steps" }];

beforeEach(() => {
  vi.clearAllMocks();
  allowedToolsNow.mockResolvedValue(["system_info"]);
  refreshSnapshot.mockResolvedValue(task);
  update.mockResolvedValue(task);
});

describe("prepareReusedConversation", () => {
  it("refreshes the skills and the tool record from the current settings", async () => {
    await prepareReusedConversation(task, skills, true);

    expect(allowedToolsNow).toHaveBeenCalledWith([]);
    expect(refreshSnapshot).toHaveBeenCalledWith("task-1", {
      skills,
      allowedTools: ["system_info"],
    });
  });

  it("clears the conversation's grants and tool switches, as a new conversation has none", async () => {
    await prepareReusedConversation(task, skills, true);

    expect(clearChatToolSettings).toHaveBeenCalledWith("session-1");
  });

  it("keeps the notes, report and error when the earlier runs are used", async () => {
    await prepareReusedConversation(task, skills, true);

    expect(update).not.toHaveBeenCalled();
  });

  it("clears the notes, report and error when the earlier runs are not used", async () => {
    await prepareReusedConversation(task, skills, false);

    expect(update).toHaveBeenCalledWith("task-1", { notes: "", report: null, error: null });
  });

  it("answers the calls the app stopped on before anything else is written", async () => {
    await prepareReusedConversation(task, skills, true);

    expect(answerPendingCalls).toHaveBeenCalledWith("session-1", expect.anything());
    expect(answerPendingCalls.mock.invocationCallOrder[0]).toBeLessThan(
      refreshSnapshot.mock.invocationCallOrder[0],
    );
  });

  it("rejects when the snapshot cannot be saved, and clears nothing", async () => {
    refreshSnapshot.mockRejectedValue(new Error("save refused"));

    await expect(prepareReusedConversation(task, skills, true)).rejects.toThrow("save refused");
    expect(clearChatToolSettings).not.toHaveBeenCalled();
  });
});
