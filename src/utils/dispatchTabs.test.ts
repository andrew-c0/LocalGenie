import { describe, expect, it } from "vitest";
import type { DispatchSchedule, DispatchStatus, DispatchTask } from "../types";
import {
  isLandingTab,
  latestActivityOf,
  rowDetailOf,
  scheduleDeletedOf,
  scheduledNeedingYou,
  scheduleOf,
  tasksOfTab,
} from "./dispatchTabs";

const MINUTE = 60_000;
const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime();

function task(
  id: string,
  scheduleId: string | null,
  status: DispatchStatus = "done",
): DispatchTask {
  return {
    id,
    sessionId: `session-${id}`,
    goal: `Goal ${id}`,
    scheduleId,
    status,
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
}

function schedule(id: string, name: string): DispatchSchedule {
  return {
    id,
    name,
    goal: "Goal",
    recurrence: '{"kind":"daily","time":"08:00"}',
    skillIds: [],
    modelId: null,
    sameConversation: false,
    useHistory: false,
    useMemory: true,
    enabled: true,
    nextRunAt: null,
    lastRunAt: null,
    lastTaskId: null,
    lastOutcome: null,
    createdAt: 1,
    updatedAt: 1,
  };
}

// Newest first, as the store keeps them: a mix of hand-started and scheduled conversations.
const tasks = [
  task("c3", null),
  task("s2", "sched-a", "needs_you"),
  task("c2", null, "running"),
  task("s1", "sched-b"),
  task("c1", null),
];

describe("tasksOfTab", () => {
  it("lists the conversations with no schedule on the Conversations tab, in their order", () => {
    expect(tasksOfTab(tasks, "conversations").map((item) => item.id)).toEqual(["c3", "c2", "c1"]);
  });

  it("lists the scheduled conversations on the Scheduled tab, the latest active first", () => {
    const withActivity = [
      { ...task("s1", "sched-b"), createdAt: 1, startedAt: 9_000 },
      { ...task("s2", "sched-a"), createdAt: 5_000, startedAt: null },
      { ...task("s3", "sched-a"), createdAt: 2_000, finishedAt: 20_000 },
    ];
    expect(tasksOfTab(withActivity, "scheduled").map((item) => item.id)).toEqual([
      "s3",
      "s1",
      "s2",
    ]);
  });

  it("moves a scheduled conversation up when its schedule runs it again", () => {
    const before = [
      { ...task("s1", "sched-a"), createdAt: 1, finishedAt: 100 },
      { ...task("s2", "sched-a"), createdAt: 2, finishedAt: 50 },
    ];
    const after = before.map((item) => (item.id === "s2" ? { ...item, startedAt: 200 } : item));
    expect(tasksOfTab(before, "scheduled")[0].id).toBe("s1");
    expect(tasksOfTab(after, "scheduled")[0].id).toBe("s2");
  });

  it("splits every conversation into exactly one tab", () => {
    const both = [...tasksOfTab(tasks, "conversations"), ...tasksOfTab(tasks, "scheduled")];
    expect(both).toHaveLength(tasks.length);
  });

  it("returns an empty list for a tab with nothing in it", () => {
    expect(tasksOfTab([task("c1", null)], "scheduled")).toEqual([]);
  });
});

describe("scheduledNeedingYou", () => {
  it("counts the scheduled conversations that wait for the user", () => {
    expect(scheduledNeedingYou(tasks)).toBe(1);
  });

  it("does not count hand-started conversations that wait for the user", () => {
    const handWaiting = [task("c1", null, "needs_you")];
    expect(scheduledNeedingYou(handWaiting)).toBe(0);
  });

  it("is 0 when no scheduled conversation waits", () => {
    expect(scheduledNeedingYou([task("s1", "sched-a", "running")])).toBe(0);
  });
});

describe("scheduleOf", () => {
  const schedules = [schedule("sched-a", "Morning digest")];

  it("returns the schedule that still exists", () => {
    expect(scheduleOf("sched-a", schedules)?.name).toBe("Morning digest");
  });

  it("returns null for a conversation a schedule did not start", () => {
    expect(scheduleOf(null, schedules)).toBeNull();
  });

  it("returns null when the schedule was deleted", () => {
    expect(scheduleOf("sched-gone", schedules)).toBeNull();
  });
});

describe("latestActivityOf", () => {
  it("is the latest of the creation, start and end", () => {
    expect(
      latestActivityOf({ ...task("t", null), createdAt: 1, startedAt: 5, finishedAt: 3 }),
    ).toBe(5);
    expect(latestActivityOf({ ...task("t", null), createdAt: 7 })).toBe(7);
  });
});

describe("rowDetailOf", () => {
  const morning = { ...schedule("sched-a", "Morning digest"), sameConversation: true };
  const separate = { ...schedule("sched-a", "Morning digest"), sameConversation: false };

  it("shows the last run of a conversation a schedule keeps", () => {
    const kept = { ...task("t", "sched-a"), startedAt: NOW - 5 * MINUTE };
    expect(rowDetailOf(kept, morning, NOW - MINUTE, NOW)).toBe(
      "Morning digest · Last run 5 min ago",
    );
  });

  it("shows the last activity for a conversation a schedule starts afresh each run", () => {
    const fresh = { ...task("t", "sched-a"), startedAt: NOW - 5 * MINUTE };
    expect(rowDetailOf(fresh, separate, NOW - 2 * MINUTE, NOW)).toBe("Morning digest · 2 min ago");
  });

  it("says the schedule was deleted, with the last activity, when it was deleted", () => {
    const orphan = { ...task("t", "sched-gone"), startedAt: NOW - 5 * MINUTE };
    expect(rowDetailOf(orphan, null, NOW - 2 * MINUTE, NOW, true)).toBe(
      "Schedule deleted · 2 min ago",
    );
  });

  it("shows the last activity without a note when no deletion is known", () => {
    const orphan = { ...task("t", "sched-gone"), startedAt: NOW - 5 * MINUTE };
    expect(rowDetailOf(orphan, null, NOW - 2 * MINUTE, NOW)).toBe("2 min ago");
  });
});

describe("scheduleDeletedOf", () => {
  const schedules = [schedule("sched-a", "Morning digest")];

  const loaded = { loaded: true, loadError: null };

  it("flags a scheduled conversation whose schedule is gone, once the list has loaded", () => {
    expect(scheduleDeletedOf(task("s1", "sched-gone"), schedules, loaded)).toBe(true);
  });

  it("does not flag a scheduled conversation whose schedule still exists", () => {
    expect(scheduleDeletedOf(task("s1", "sched-a"), schedules, loaded)).toBe(false);
  });

  it("does not flag anything while the list has not loaded", () => {
    const loading = { loaded: false, loadError: null };
    expect(scheduleDeletedOf(task("s1", "sched-gone"), [], loading)).toBe(false);
  });

  it("does not flag anything after a failed load, even one after an earlier success", () => {
    const failed = { loaded: true, loadError: "offline" };
    expect(scheduleDeletedOf(task("s1", "sched-gone"), [], failed)).toBe(false);
  });

  it("never flags a conversation a person started by hand", () => {
    expect(scheduleDeletedOf(task("c1", null), [], loaded)).toBe(false);
  });
});

describe("isLandingTab", () => {
  it("accepts the two tab values", () => {
    expect(isLandingTab("conversations")).toBe(true);
    expect(isLandingTab("scheduled")).toBe(true);
  });

  it("rejects any other value", () => {
    expect(isLandingTab("all")).toBe(false);
    expect(isLandingTab(undefined)).toBe(false);
  });
});
