import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DispatchSchedule } from "../types";
import {
  storedVersionOf,
  useDispatchScheduleStore,
  withoutSchedule,
  withSchedule,
} from "./dispatchScheduleStore";

const listDispatchSchedules = vi.fn();
const saveDispatchSchedule = vi.fn();
const deleteDispatchSchedule = vi.fn();
const recordDispatchScheduleRun = vi.fn();
vi.mock("../services/dispatchSchedules", () => ({
  listDispatchSchedules: () => listDispatchSchedules(),
  saveDispatchSchedule: (...args: unknown[]) => saveDispatchSchedule(...args),
  deleteDispatchSchedule: (...args: unknown[]) => deleteDispatchSchedule(...args),
  recordDispatchScheduleRun: (...args: unknown[]) => recordDispatchScheduleRun(...args),
}));

function schedule(
  id: string,
  createdAt: number,
  overrides: Partial<DispatchSchedule> = {},
): DispatchSchedule {
  return {
    id,
    name: `Schedule ${id}`,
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
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  useDispatchScheduleStore.setState({ schedules: [], loaded: false, loadError: null });
});

describe("the list helpers", () => {
  it("withSchedule adds a new schedule oldest first", () => {
    const list = withSchedule([schedule("b", 2)], schedule("a", 1));
    expect(list.map((s) => s.id)).toEqual(["a", "b"]);
  });

  it("withSchedule replaces the schedule with the same id", () => {
    const list = withSchedule(
      [schedule("a", 1, { name: "Old" })],
      schedule("a", 1, { name: "New" }),
    );
    expect(list.map((s) => s.name)).toEqual(["New"]);
  });

  it("withoutSchedule removes the schedule with the id", () => {
    expect(withoutSchedule([schedule("a", 1), schedule("b", 2)], "a").map((s) => s.id)).toEqual([
      "b",
    ]);
  });
});

describe("load", () => {
  it("reads the schedules oldest first and marks the list loaded", async () => {
    listDispatchSchedules.mockResolvedValue([schedule("b", 2), schedule("a", 1)]);
    await useDispatchScheduleStore.getState().load();
    const state = useDispatchScheduleStore.getState();
    expect(state.schedules.map((s) => s.id)).toEqual(["a", "b"]);
    expect(state).toMatchObject({ loaded: true, loadError: null });
  });

  it("keeps the first-load failure as the raw error, and a retry can clear it", async () => {
    const failure = new Error("database locked");
    listDispatchSchedules.mockRejectedValueOnce(failure);
    await useDispatchScheduleStore.getState().load();
    expect(useDispatchScheduleStore.getState()).toMatchObject({
      loaded: false,
      loadError: failure,
    });

    listDispatchSchedules.mockResolvedValueOnce([schedule("a", 1)]);
    await useDispatchScheduleStore.getState().load();
    expect(useDispatchScheduleStore.getState()).toMatchObject({ loaded: true, loadError: null });
  });
});

describe("save, remove and recordRun", () => {
  it("puts a saved schedule into the list as the backend returns it", async () => {
    const saved = schedule("a", 1, { name: "Saved" });
    saveDispatchSchedule.mockResolvedValue(saved);
    const input = {
      id: null,
      name: "Saved",
      goal: "Goal",
      recurrence: "{}",
      skillIds: [],
      modelId: null,
      sameConversation: false,
      useHistory: false,
      useMemory: true,
      enabled: true,
      nextRunAt: null,
    };
    await useDispatchScheduleStore.getState().save(input);
    expect(saveDispatchSchedule).toHaveBeenCalledWith(input);
    expect(useDispatchScheduleStore.getState().schedules).toEqual([saved]);
  });

  it("leaves the list as it was when a save is refused", async () => {
    useDispatchScheduleStore.setState({ schedules: [schedule("a", 1)] });
    saveDispatchSchedule.mockRejectedValue(new Error("Schedule limit reached"));
    await expect(
      useDispatchScheduleStore.getState().save({
        id: null,
        name: "x",
        goal: "y",
        recurrence: "{}",
        skillIds: [],
        modelId: null,
        sameConversation: false,
        useHistory: false,
        useMemory: true,
        enabled: true,
        nextRunAt: null,
      }),
    ).rejects.toThrow("Schedule limit reached");
    expect(useDispatchScheduleStore.getState().schedules.map((s) => s.id)).toEqual(["a"]);
  });

  it("removes a deleted schedule from the list", async () => {
    useDispatchScheduleStore.setState({ schedules: [schedule("a", 1), schedule("b", 2)] });
    deleteDispatchSchedule.mockResolvedValue(undefined);
    await useDispatchScheduleStore.getState().remove("a");
    expect(deleteDispatchSchedule).toHaveBeenCalledWith("a");
    expect(useDispatchScheduleStore.getState().schedules.map((s) => s.id)).toEqual(["b"]);
  });

  it("shows the schedule a recorded run returns", async () => {
    useDispatchScheduleStore.setState({ schedules: [schedule("a", 1)] });
    const run = { id: "a", lastRunAt: 5, nextRunAt: 9, lastTaskId: "t1", outcome: "Started" };
    const updated = schedule("a", 1, {
      lastRunAt: 5,
      nextRunAt: 9,
      lastTaskId: "t1",
      lastOutcome: "Started",
    });
    recordDispatchScheduleRun.mockResolvedValue(updated);
    await useDispatchScheduleStore.getState().recordRun(run);
    expect(recordDispatchScheduleRun).toHaveBeenCalledWith(run);
    expect(useDispatchScheduleStore.getState().schedules).toEqual([updated]);
  });
});

describe("storedVersionOf", () => {
  it("returns the stored schedule, with the due time a run has since moved", () => {
    const opened = schedule("a", 1, { nextRunAt: 100 });
    useDispatchScheduleStore.setState({ schedules: [schedule("a", 1, { nextRunAt: 200 })] });
    expect(storedVersionOf(opened).nextRunAt).toBe(200);
  });

  it("returns the copy it was given when the schedule is no longer stored", () => {
    const copy = schedule("gone", 1);
    expect(storedVersionOf(copy)).toBe(copy);
  });
});
