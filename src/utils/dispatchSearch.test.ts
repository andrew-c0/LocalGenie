import { describe, expect, it } from "vitest";
import type { DispatchTask } from "../types";
import { filterDispatchTasks, normalizeQuery } from "./dispatchSearch";

const task = (id: string, goal: string): DispatchTask => ({
  id,
  sessionId: `s-${id}`,
  goal,
  scheduleId: null,
  status: "done",
  allowedTools: [],
  limits: { maxSteps: 0, maxMinutes: 0 },
  notes: "",
  report: null,
  error: null,
  steps: 0,
  skills: [],
  useMemory: true,
  memory: [],
  createdAt: 0,
  startedAt: null,
  finishedAt: null,
});

const tasks = [
  task("a", "Summarise the Quarterly Report"),
  task("b", "Clean the downloads folder"),
  task("c", "Plan a trip"),
];

describe("normalizeQuery", () => {
  it("trims and lower-cases", () => {
    expect(normalizeQuery("  Report  ")).toBe("report");
  });
});

describe("filterDispatchTasks", () => {
  it("keeps every conversation for an empty or blank query", () => {
    expect(filterDispatchTasks(tasks, "", {})).toEqual(tasks);
    expect(filterDispatchTasks(tasks, "   ", {})).toEqual(tasks);
  });

  it("matches the first message, case-insensitively", () => {
    expect(filterDispatchTasks(tasks, "QUARTERLY", {}).map((t) => t.id)).toEqual(["a"]);
  });

  it("matches the title, which is the renamed session title when there is one", () => {
    const titles = { "s-c": "Holiday packing list" };
    expect(filterDispatchTasks(tasks, "packing", titles).map((t) => t.id)).toEqual(["c"]);
  });

  it("still matches the first message of a renamed conversation", () => {
    const titles = { "s-a": "Notes" };
    expect(filterDispatchTasks(tasks, "quarterly", titles).map((t) => t.id)).toEqual(["a"]);
  });

  it("returns nothing when no conversation matches", () => {
    expect(filterDispatchTasks(tasks, "zebra", {})).toEqual([]);
  });
});
