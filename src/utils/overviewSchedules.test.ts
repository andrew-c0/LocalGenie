import { describe, expect, it } from "vitest";
import type { DispatchSchedule } from "../types";
import { upcomingRunsOf } from "./overviewSchedules";

function schedule(id: string, enabled: boolean, nextRunAt: number | null): DispatchSchedule {
  return {
    id,
    name: id,
    goal: "",
    recurrence: "{}",
    skillIds: [],
    modelId: null,
    sameConversation: false,
    useHistory: false,
    useMemory: false,
    enabled,
    nextRunAt,
    lastRunAt: null,
    lastTaskId: null,
    lastOutcome: null,
    createdAt: 0,
    updatedAt: 0,
  };
}

describe("upcomingRunsOf", () => {
  it("lists enabled schedules with a next run, soonest first, at most three", () => {
    const picked = upcomingRunsOf([
      schedule("late", true, 400),
      schedule("off", false, 50),
      schedule("none", true, null),
      schedule("soon", true, 100),
      schedule("mid", true, 200),
      schedule("last", true, 300),
    ]);
    expect(picked.map((run) => [run.schedule.id, run.at])).toEqual([
      ["soon", 100],
      ["mid", 200],
      ["last", 300],
    ]);
  });

  it("is empty when no schedule runs next", () => {
    expect(upcomingRunsOf([schedule("off", false, 1)])).toEqual([]);
  });
});
