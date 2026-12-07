import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteDispatchSchedule,
  listDispatchSchedules,
  recordDispatchScheduleRun,
  saveDispatchSchedule,
} from "./dispatchSchedules";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));

beforeEach(() => {
  vi.clearAllMocks();
  invoke.mockResolvedValue(undefined);
});

// The command names and argument keys are the IPC contract with the backend (`commands/dispatch_schedules.rs`).
describe("the schedule commands", () => {
  it("lists the schedules with no arguments", async () => {
    await listDispatchSchedules();
    expect(invoke).toHaveBeenCalledWith("dispatch_schedule_list");
  });

  it("saves a schedule under the `schedule` key", async () => {
    const input = {
      id: null,
      name: "Morning",
      goal: "Summarise",
      recurrence: '{"kind":"daily","time":"08:00"}',
      skillIds: [],
      modelId: null,
      sameConversation: true,
      useHistory: false,
      useMemory: true,
      enabled: true,
      nextRunAt: 1,
    };
    await saveDispatchSchedule(input);
    expect(invoke).toHaveBeenCalledWith("dispatch_schedule_save", { schedule: input });
  });

  it("deletes a schedule by its id", async () => {
    await deleteDispatchSchedule("s1");
    expect(invoke).toHaveBeenCalledWith("dispatch_schedule_delete", { id: "s1" });
  });

  it("records a run with its fields as the arguments", async () => {
    await recordDispatchScheduleRun({
      id: "s1",
      lastRunAt: 10,
      nextRunAt: 20,
      lastTaskId: "t1",
      outcome: "Started",
    });
    expect(invoke).toHaveBeenCalledWith("dispatch_schedule_record_run", {
      id: "s1",
      lastRunAt: 10,
      nextRunAt: 20,
      lastTaskId: "t1",
      outcome: "Started",
    });
  });
});
