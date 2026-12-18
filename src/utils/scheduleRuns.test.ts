import { describe, expect, it } from "vitest";
import type { ConversationEntry } from "./conversationEntries";
import {
  deletedScheduleRunsOf,
  LANDING_SCHEDULES_MAX,
  landingSchedulesOf,
  runsOfSchedule,
  scheduleDeletedOf,
  scheduleOpenPathOf,
  scheduleStateOf,
  waitingRunOf,
} from "./scheduleRuns";
import { scheduleFixture } from "./testFixtures";

const LOADED = { loaded: true, loadError: null };

function runOf(
  id: string,
  status: ConversationEntry["status"],
  scheduleId: string | null,
  updatedAt = 0,
): ConversationEntry {
  return {
    id,
    sessionId: id,
    title: id,
    snippet: "",
    updatedAt,
    pinned: false,
    hasFiles: false,
    messageCount: 1,
    modelId: null,
    status,
    scheduleId,
    searchText: id,
  };
}

describe("scheduleDeletedOf", () => {
  const schedules = [scheduleFixture({ id: "s1" })];

  it("flags a run whose schedule is gone, once the list has loaded", () => {
    expect(scheduleDeletedOf("gone", schedules, LOADED)).toBe(true);
    expect(scheduleDeletedOf("s1", schedules, LOADED)).toBe(false);
  });

  it("flags nothing while the list loads, after a failed read, or for a run started by hand", () => {
    expect(scheduleDeletedOf("gone", schedules, { loaded: false, loadError: null })).toBe(false);
    expect(scheduleDeletedOf("gone", schedules, { loaded: true, loadError: "offline" })).toBe(
      false,
    );
    expect(scheduleDeletedOf(null, schedules, LOADED)).toBe(false);
  });
});

describe("runsOfSchedule and deletedScheduleRunsOf", () => {
  const entries = [
    runOf("r1", "done", "s1", 3),
    runOf("hand", "done", null, 2),
    runOf("r2", "running", "s1", 1),
    runOf("orphan", "done", "gone", 0),
  ];

  it("keeps the runs of one schedule in the order given", () => {
    expect(runsOfSchedule(entries, "s1").map((run) => run.id)).toEqual(["r1", "r2"]);
  });

  it("lists the runs whose schedule was deleted", () => {
    const deleted = deletedScheduleRunsOf(entries, [scheduleFixture({ id: "s1" })], LOADED);
    expect(deleted.map((run) => run.id)).toEqual(["orphan"]);
  });
});

describe("waitingRunOf", () => {
  it("is the first run that needs the user, or null", () => {
    const runs = [
      runOf("a", "done", "s"),
      runOf("b", "needs_you", "s"),
      runOf("c", "needs_you", "s"),
    ];
    expect(waitingRunOf(runs)?.id).toBe("b");
    expect(waitingRunOf([runOf("a", "done", "s")])).toBeNull();
  });
});

describe("scheduleStateOf", () => {
  const schedule = scheduleFixture({ id: "s1" });

  it("shows Needs you in amber with the waiting run, even on an off schedule", () => {
    const state = scheduleStateOf({ ...schedule, enabled: false }, [runOf("w", "needs_you", "s1")]);
    expect(state).toEqual({
      status: "needs_you",
      run: expect.objectContaining({ id: "w" }),
    });
  });

  it("shows Off for a disabled schedule with no run that waits", () => {
    expect(scheduleStateOf({ ...schedule, enabled: false }, [runOf("r", "done", "s1")])).toEqual({
      status: "off",
      run: null,
    });
  });

  it("takes the newest run's status otherwise", () => {
    const state = scheduleStateOf(schedule, [
      runOf("r", "done", "s1"),
      runOf("old", "failed", "s1"),
    ]);
    expect(state).toMatchObject({ status: "done" });
    expect(state.run?.id).toBe("r");
    expect(scheduleStateOf(schedule, [runOf("r", "running", "s1")]).status).toBe("running");
  });

  it("reads Not run yet for a schedule that never ran", () => {
    expect(scheduleStateOf(schedule, [])).toEqual({
      status: "not_run",
      run: null,
    });
  });
});

describe("scheduleOpenPathOf", () => {
  it("opens the waiting run directly", () => {
    const runs = [runOf("task-1", "needs_you", "s1")];
    expect(scheduleOpenPathOf("s1", runs)).toBe("/dispatch/task-1");
  });

  it("opens the schedules page with the schedule expanded otherwise", () => {
    expect(scheduleOpenPathOf("s 1", [runOf("r", "done", "s 1")])).toBe(
      "/dispatch/schedules?schedule=s%201",
    );
  });
});

describe("landingSchedulesOf", () => {
  const schedule = (id: string) => scheduleFixture({ id, name: id });
  const ids = (list: readonly { id: string }[]) => list.map((item) => item.id);

  it("puts a schedule with a run that waits for the user first", () => {
    const schedules = [schedule("a"), schedule("b")];
    const entries = [runOf("a1", "done", "a", 900), runOf("b1", "needs_you", "b", 100)];
    expect(ids(landingSchedulesOf(schedules, entries))).toEqual(["b", "a"]);
  });

  it("orders the rest by the newest run, and puts never-run schedules last", () => {
    const schedules = [schedule("never"), schedule("old"), schedule("new")];
    const entries = [runOf("o", "done", "old", 100), runOf("n", "done", "new", 500)];
    expect(ids(landingSchedulesOf(schedules, entries))).toEqual(["new", "old", "never"]);
  });

  it("uses the newest of a schedule's runs", () => {
    const schedules = [schedule("a"), schedule("b")];
    const entries = [
      runOf("a-old", "done", "a", 100),
      runOf("a-new", "done", "a", 800),
      runOf("b1", "done", "b", 500),
    ];
    expect(ids(landingSchedulesOf(schedules, entries))).toEqual(["a", "b"]);
  });

  it("keeps the given order for ties", () => {
    const schedules = [schedule("x"), schedule("y")];
    expect(ids(landingSchedulesOf(schedules, []))).toEqual(["x", "y"]);
  });

  it("shows at most LANDING_SCHEDULES_MAX schedules", () => {
    const schedules = Array.from({ length: LANDING_SCHEDULES_MAX + 3 }, (_, index) =>
      schedule(`s${index}`),
    );
    const shown = landingSchedulesOf(schedules, []);
    expect(shown).toHaveLength(LANDING_SCHEDULES_MAX);
    expect(LANDING_SCHEDULES_MAX).toBe(4);
  });
});
