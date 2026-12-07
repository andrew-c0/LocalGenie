import { describe, expect, it } from "vitest";
import type { DispatchSchedule } from "../types";
import { nextRunAfter, serialiseRecurrence } from "./dispatchSchedule";
import {
  draftOf,
  intervalFieldsOf,
  intervalRangeOf,
  intervalRangeText,
  LOADED_MODEL_VALUE,
  modelIdOfValue,
  modelValueOf,
  nextRunOnSave,
  recurrenceOfDraft,
  type ScheduleDraft,
  scheduleDraftErrors,
  scheduleInputOf,
  scheduleToggleInput,
  storedScheduleInput,
} from "./dispatchScheduleForm";
import { scheduleFormIsValid } from "./dispatchScheduleLimits";

const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime();
const NEXT_0800 = new Date(2026, 5, 11, 8, 0, 0).getTime();

function schedule(overrides: Partial<DispatchSchedule> = {}): DispatchSchedule {
  return {
    id: "s1",
    name: "Morning",
    goal: "Summarise my notes",
    recurrence: serialiseRecurrence({ kind: "daily", time: "08:00" }),
    skillIds: ["a"],
    modelId: null,
    sameConversation: false,
    useHistory: false,
    useMemory: true,
    enabled: true,
    nextRunAt: NEXT_0800,
    lastRunAt: null,
    lastTaskId: null,
    lastOutcome: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function draft(overrides: Partial<ScheduleDraft> = {}): ScheduleDraft {
  return {
    name: "Morning",
    goal: "Summarise my notes",
    kind: "daily",
    time: "08:00",
    days: [1, 2, 3, 4, 5],
    everyValue: 6,
    everyUnit: "hours",
    skillIds: [],
    modelId: null,
    sameConversation: true,
    useHistory: false,
    useMemory: true,
    ...overrides,
  };
}

describe("draftOf", () => {
  it("starts a new schedule daily at 08:00 on weekdays, on the loaded model", () => {
    const fresh = draftOf(null);
    expect(fresh).toMatchObject({
      name: "",
      goal: "",
      kind: "daily",
      time: "08:00",
      days: [1, 2, 3, 4, 5],
      modelId: null,
      skillIds: [],
    });
  });

  it("starts a new schedule with its runs in one conversation, without the earlier runs as context", () => {
    expect(draftOf(null)).toMatchObject({ sameConversation: true, useHistory: false });
  });

  it("reads the run settings a saved schedule stores, so an existing one keeps a new conversation per run", () => {
    expect(draftOf(schedule({ sameConversation: false, useHistory: false }))).toMatchObject({
      sameConversation: false,
      useHistory: false,
      useMemory: true,
    });
    expect(draftOf(schedule({ sameConversation: true, useHistory: true }))).toMatchObject({
      sameConversation: true,
      useHistory: true,
      useMemory: true,
    });
  });

  it("reads a saved schedule's recurrence, skills and model", () => {
    const saved = schedule({
      recurrence: serialiseRecurrence({ kind: "weekly", days: [0, 6], time: "09:15" }),
      modelId: "gemma",
      skillIds: ["a", "b"],
    });
    expect(draftOf(saved)).toMatchObject({
      kind: "weekly",
      time: "09:15",
      days: [0, 6],
      modelId: "gemma",
      skillIds: ["a", "b"],
    });
  });

  it("shows an interval in whole hours when it is a whole number of them", () => {
    const hourly = schedule({
      recurrence: serialiseRecurrence({ kind: "interval", everyMinutes: 360 }),
    });
    expect(draftOf(hourly)).toMatchObject({ kind: "interval", everyValue: 6, everyUnit: "hours" });
    const minutes = schedule({
      recurrence: serialiseRecurrence({ kind: "interval", everyMinutes: 45 }),
    });
    expect(draftOf(minutes)).toMatchObject({
      kind: "interval",
      everyValue: 45,
      everyUnit: "minutes",
    });
  });

  it("starts from the defaults when the stored recurrence cannot be read", () => {
    const broken = schedule({ recurrence: "{oops" });
    expect(draftOf(broken)).toMatchObject({ kind: "daily", time: "08:00" });
  });
});

describe("intervalFieldsOf", () => {
  it("uses hours for whole hours and minutes otherwise", () => {
    expect(intervalFieldsOf(120)).toEqual({ value: 2, unit: "hours" });
    expect(intervalFieldsOf(90)).toEqual({ value: 90, unit: "minutes" });
  });
});

describe("recurrenceOfDraft", () => {
  it("converts hours to minutes for an interval", () => {
    expect(
      recurrenceOfDraft(draft({ kind: "interval", everyValue: 6, everyUnit: "hours" })),
    ).toEqual({
      kind: "interval",
      everyMinutes: 360,
    });
    expect(
      recurrenceOfDraft(draft({ kind: "interval", everyValue: 30, everyUnit: "minutes" })),
    ).toEqual({
      kind: "interval",
      everyMinutes: 30,
    });
  });

  it("sorts and de-duplicates the weekdays of a weekly schedule", () => {
    expect(recurrenceOfDraft(draft({ kind: "weekly", days: [5, 1, 5], time: "18:30" }))).toEqual({
      kind: "weekly",
      days: [1, 5],
      time: "18:30",
    });
  });

  it("builds a daily recurrence from the time", () => {
    expect(recurrenceOfDraft(draft({ kind: "daily", time: "07:45" }))).toEqual({
      kind: "daily",
      time: "07:45",
    });
  });
});

describe("scheduleDraftErrors and scheduleFormIsValid", () => {
  it("accepts a complete draft", () => {
    expect(scheduleFormIsValid(scheduleDraftErrors(draft()))).toBe(true);
  });

  it("asks for a name and a goal", () => {
    const errors = scheduleDraftErrors(draft({ name: "  ", goal: "" }));
    expect(errors.name).toBe("A schedule needs a name.");
    expect(errors.goal).toContain("A schedule needs a goal");
    expect(scheduleFormIsValid(errors)).toBe(false);
  });

  it("names the name and goal length limits", () => {
    expect(scheduleDraftErrors(draft({ name: "x".repeat(61) })).name).toBe(
      "A schedule name can be at most 60 characters.",
    );
    expect(scheduleDraftErrors(draft({ goal: "x".repeat(4001) })).goal).toBe(
      "A schedule's goal can be at most 4000 characters.",
    );
  });

  it("passes the recurrence problem through, for an interval outside its range", () => {
    const errors = scheduleDraftErrors(
      draft({ kind: "interval", everyValue: 4, everyUnit: "minutes" }),
    );
    expect(errors.recurrence).toBe("Repeat every 5 minutes to 7 days.");
  });

  it("accepts an interval of 5 minutes, and of 1 hour", () => {
    expect(
      scheduleDraftErrors(draft({ kind: "interval", everyValue: 5, everyUnit: "minutes" }))
        .recurrence,
    ).toBeNull();
    expect(
      scheduleDraftErrors(draft({ kind: "interval", everyValue: 1, everyUnit: "hours" }))
        .recurrence,
    ).toBeNull();
  });

  it("reads a typed 10 minutes as 10 minutes, not clamped to the minimum", () => {
    expect(
      recurrenceOfDraft(draft({ kind: "interval", everyValue: 10, everyUnit: "minutes" })),
    ).toEqual({ kind: "interval", everyMinutes: 10 });
  });
});

describe("intervalRangeOf", () => {
  it("runs from 5 minutes to 7 days in minutes", () => {
    expect(intervalRangeOf("minutes")).toEqual({ min: 5, max: 10080 });
  });

  it("runs from 1 hour to 7 days in hours", () => {
    expect(intervalRangeOf("hours")).toEqual({ min: 1, max: 168 });
  });
});

describe("intervalRangeText", () => {
  it("states the range in the unit shown", () => {
    expect(intervalRangeText("minutes")).toBe("From 5 minutes to 7 days.");
    expect(intervalRangeText("hours")).toBe("From 1 hour to 7 days.");
  });

  it("refuses a weekly schedule with no day", () => {
    expect(scheduleDraftErrors(draft({ kind: "weekly", days: [] })).recurrence).toBe(
      "Pick at least one day.",
    );
  });

  it("refuses more than eight skills", () => {
    const nine = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
    expect(scheduleDraftErrors(draft({ skillIds: nine })).skills).toBe(
      "A schedule can use at most 8 skills.",
    );
    expect(scheduleDraftErrors(draft({ skillIds: nine.slice(0, 8) })).skills).toBeNull();
  });
});

describe("nextRunOnSave", () => {
  it("sets the next run from now for a new schedule", () => {
    const recurrence = { kind: "daily" as const, time: "08:00" };
    expect(nextRunOnSave(null, true, recurrence, NOW)).toBe(NEXT_0800);
  });

  it("keeps the due time of an enabled schedule whose recurrence did not change", () => {
    const due = NOW + 999;
    const existing = schedule({ nextRunAt: due });
    const recurrence = { kind: "daily" as const, time: "08:00" };
    expect(nextRunOnSave(existing, true, recurrence, NOW)).toBe(due);
  });

  it("recomputes the due time when the recurrence changes", () => {
    const existing = schedule({ nextRunAt: NOW + 999 });
    const recurrence = { kind: "daily" as const, time: "09:00" };
    expect(nextRunOnSave(existing, true, recurrence, NOW)).toBe(
      nextRunAfter(recurrence, new Date(NOW)),
    );
  });

  it("sets the due time when a schedule is switched on", () => {
    const off = schedule({ enabled: false, nextRunAt: null });
    const recurrence = { kind: "daily" as const, time: "08:00" };
    expect(nextRunOnSave(off, true, recurrence, NOW)).toBe(NEXT_0800);
  });

  it("keeps the due time of a schedule that is switched off", () => {
    const existing = schedule({ nextRunAt: NOW + 5 });
    const recurrence = { kind: "daily" as const, time: "08:00" };
    expect(nextRunOnSave(existing, false, recurrence, NOW)).toBe(NOW + 5);
  });
});

describe("scheduleInputOf", () => {
  it("builds the input for a new schedule: enabled, trimmed, with its due time", () => {
    const input = scheduleInputOf(draft({ name: "  Morning  ", goal: " Summarise " }), null, NOW);
    expect(input).toEqual({
      id: null,
      name: "Morning",
      goal: "Summarise",
      recurrence: serialiseRecurrence({ kind: "daily", time: "08:00" }),
      skillIds: [],
      modelId: null,
      sameConversation: true,
      useHistory: false,
      useMemory: true,
      enabled: true,
      nextRunAt: NEXT_0800,
    });
  });

  it("saves the earlier runs as context only while the runs share a conversation", () => {
    const shared = scheduleInputOf(draft({ sameConversation: true, useHistory: true }), null, NOW);
    expect(shared).toMatchObject({ sameConversation: true, useHistory: true });

    const separate = scheduleInputOf(
      draft({ sameConversation: false, useHistory: true }),
      null,
      NOW,
    );
    expect(separate).toMatchObject({ sameConversation: false, useHistory: false });
  });

  it("keeps the on or off state of an edited schedule", () => {
    const off = schedule({ enabled: false, nextRunAt: null });
    expect(scheduleInputOf(draft(), off, NOW)).toMatchObject({
      id: "s1",
      enabled: false,
      nextRunAt: null,
    });
  });
});

describe("scheduleToggleInput", () => {
  it("switches a schedule on with a due time from now", () => {
    const off = schedule({ enabled: false, nextRunAt: null });
    expect(scheduleToggleInput(off, true, NOW)).toMatchObject({
      enabled: true,
      nextRunAt: NEXT_0800,
    });
  });

  it("switches a schedule off and keeps its due time and its other fields", () => {
    const on = schedule({ nextRunAt: NEXT_0800, modelId: "gemma" });
    expect(scheduleToggleInput(on, false, NOW)).toEqual({
      id: "s1",
      name: "Morning",
      goal: "Summarise my notes",
      recurrence: on.recurrence,
      skillIds: ["a"],
      modelId: "gemma",
      sameConversation: false,
      useHistory: false,
      useMemory: true,
      enabled: false,
      nextRunAt: NEXT_0800,
    });
  });

  it("keeps the due time when the recurrence cannot be read", () => {
    const broken = schedule({ enabled: false, recurrence: "{oops", nextRunAt: null });
    expect(scheduleToggleInput(broken, true, NOW).nextRunAt).toBeNull();
  });
});

describe("the model field's value", () => {
  it("maps the loaded model to the sentinel and back", () => {
    expect(modelValueOf(null)).toBe(LOADED_MODEL_VALUE);
    expect(modelIdOfValue(LOADED_MODEL_VALUE)).toBeNull();
    expect(modelValueOf("gemma")).toBe("gemma");
    expect(modelIdOfValue("gemma")).toBe("gemma");
  });
});

describe("the memory switch of a schedule", () => {
  it("is on for a new schedule and kept from a stored one", () => {
    expect(draftOf(null).useMemory).toBe(true);
    expect(draftOf(schedule({ useMemory: false })).useMemory).toBe(false);
  });

  it("is sent as the draft has it, and kept by a stored schedule's run record", () => {
    expect(scheduleInputOf(draft({ useMemory: false }), null, NOW).useMemory).toBe(false);
    expect(scheduleInputOf(draft({ useMemory: true }), null, NOW).useMemory).toBe(true);
    expect(storedScheduleInput(schedule({ useMemory: false }), 5).useMemory).toBe(false);
  });
});
