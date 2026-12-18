import { describe, expect, it } from "vitest";
import {
  canAddSchedule,
  canPickScheduleSkill,
  SCHEDULE_SKILLS_MAX,
  SCHEDULES_MAX_TOTAL,
  scheduleFieldErrors,
} from "./dispatchScheduleLimits";
import {
  failedRunOutcome,
  MISSED_OUTCOME,
  modelMissingOutcome,
  skippedRunOutcome,
  startedOutcome,
} from "./dispatchScheduleOutcome";

describe("startedOutcome", () => {
  it("says Started when nothing is noted", () => {
    expect(startedOutcome(false, 0)).toBe("Started");
  });

  it("notes a wait behind another conversation", () => {
    expect(startedOutcome(true, 0)).toBe("Started (waiting behind another conversation)");
  });

  it("counts the skills that were left out, in the singular and the plural", () => {
    expect(startedOutcome(false, 1)).toBe("Started (1 skill was off or deleted)");
    expect(startedOutcome(false, 2)).toBe("Started (2 skills were off or deleted)");
  });

  it("joins both notes", () => {
    expect(startedOutcome(true, 1)).toBe(
      "Started (waiting behind another conversation; 1 skill was off or deleted)",
    );
  });
});

describe("the other outcomes", () => {
  it("say what happened in full sentences", () => {
    expect(MISSED_OUTCOME).toBe("Missed: the app was closed or asleep at the due time");
    expect(skippedRunOutcome("Load a model to run a conversation.")).toBe(
      "Skipped: Load a model to run a conversation.",
    );
    expect(modelMissingOutcome("gemma")).toBe("Skipped: gemma is no longer installed");
    expect(failedRunOutcome("database locked")).toBe("Could not start: database locked");
  });
});

describe("count limits", () => {
  it("keeps at most twenty schedules and eight skills per schedule", () => {
    expect(canAddSchedule(SCHEDULES_MAX_TOTAL - 1)).toBe(true);
    expect(canAddSchedule(SCHEDULES_MAX_TOTAL)).toBe(false);
    expect(canPickScheduleSkill(SCHEDULE_SKILLS_MAX - 1)).toBe(true);
    expect(canPickScheduleSkill(SCHEDULE_SKILLS_MAX)).toBe(false);
  });

  it("reads the limits as the backend does: name 60, goal 4000", () => {
    const valid = {
      name: "x".repeat(60),
      goal: "x".repeat(4000),
      recurrence: { kind: "daily" as const, time: "08:00" },
      skillCount: 8,
    };
    expect(scheduleFieldErrors(valid)).toEqual({
      name: null,
      goal: null,
      recurrence: null,
      skills: null,
    });
    expect(scheduleFieldErrors({ ...valid, name: "x".repeat(61) }).name).not.toBeNull();
    expect(scheduleFieldErrors({ ...valid, goal: "x".repeat(4001) }).goal).not.toBeNull();
  });
});
