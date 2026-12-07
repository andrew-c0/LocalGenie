import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));

import { createDispatchTask } from "./dispatch";
import { deleteDispatchSkill, listDispatchSkills, saveDispatchSkill } from "./dispatchSkills";

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(undefined);
});

describe("createDispatchTask", () => {
  it("sends the goal, the tools and the attached skills as the snapshot", async () => {
    const skills = [{ name: "Plan", body: "1. Plan it." }];
    await createDispatchTask("Sort files", ["read_text_file"], skills, null);
    expect(invoke).toHaveBeenCalledWith("dispatch_create", {
      goal: "Sort files",
      allowedTools: ["read_text_file"],
      skills,
      scheduleId: null,
    });
  });

  it("sends the schedule that starts the conversation", async () => {
    await createDispatchTask("Morning digest", [], [], "schedule-1");
    expect(invoke).toHaveBeenCalledWith("dispatch_create", {
      goal: "Morning digest",
      allowedTools: [],
      skills: [],
      scheduleId: "schedule-1",
    });
  });
});

describe("the skill commands", () => {
  it("list, save and delete call the backend commands with the camelCase payloads", async () => {
    await listDispatchSkills();
    expect(invoke).toHaveBeenLastCalledWith("dispatch_skill_list");

    const input = { id: null, name: "Plan", description: "", body: "1. Plan.", enabled: true };
    await saveDispatchSkill(input);
    expect(invoke).toHaveBeenLastCalledWith("dispatch_skill_save", { skill: input });

    await deleteDispatchSkill("s1");
    expect(invoke).toHaveBeenLastCalledWith("dispatch_skill_delete", { id: "s1" });
  });
});
