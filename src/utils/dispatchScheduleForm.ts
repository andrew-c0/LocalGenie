import type { DispatchSchedule, DispatchScheduleInput } from "../types";
import {
  INTERVAL_MAX_MINUTES,
  INTERVAL_MIN_MINUTES,
  nextRunAfter,
  parseRecurrence,
  type Recurrence,
  serialiseRecurrence,
} from "./dispatchSchedule";
import { type ScheduleFieldErrors, scheduleFieldErrors } from "./dispatchScheduleLimits";

/** The kinds of recurrence the form offers. */
export type RecurrenceKind = Recurrence["kind"];

/** The unit of an interval the form shows. Stored as minutes. */
export type IntervalUnit = "minutes" | "hours";

/**
 * The value the model field holds for "The model that is loaded". The field's options are installed model names,
 * which never take this value.
 */
export const LOADED_MODEL_VALUE = "__loaded__";

/** The time a new schedule starts at. */
export const DEFAULT_TIME = "08:00";

/** The form's fields as the user has them. A schedule is saved from a draft; the recurrence is built from it. */
export interface ScheduleDraft {
  name: string;
  goal: string;
  kind: RecurrenceKind;
  /** The clock time for a daily or weekly schedule, "HH:MM". */
  time: string;
  /** The weekdays of a weekly schedule, 0 (Sunday) to 6 (Saturday). */
  days: number[];
  /** The interval's number, in `everyUnit`. */
  everyValue: number;
  everyUnit: IntervalUnit;
  skillIds: string[];
  /** The model each conversation runs on, or null for the model that is loaded. */
  modelId: string | null;
  /** True when each run goes into one conversation (on for a new schedule). */
  sameConversation: boolean;
  /** With sameConversation, true when the model sees the earlier runs (off for a new schedule). */
  useHistory: boolean;
  /** True when the conversations each run starts use Dispatch memory (on for a new schedule). */
  useMemory: boolean;
}

const WEEKDAYS = [1, 2, 3, 4, 5];
const DEFAULT_INTERVAL: { value: number; unit: IntervalUnit } = { value: 6, unit: "hours" };

/** The least and most an interval's number may be in its unit. */
export interface IntervalRange {
  min: number;
  max: number;
}

/**
 * The range of an interval's number in its unit: 5 minutes to 7 days, or 1 hour to 7 days. The minimum in hours is
 * the whole hours that reach the minimum in minutes. The number is validated against this range by the recurrence
 * check, so a typed value outside it is shown as an error rather than changed.
 */
export function intervalRangeOf(unit: IntervalUnit): IntervalRange {
  if (unit === "hours") {
    return { min: Math.ceil(INTERVAL_MIN_MINUTES / 60), max: INTERVAL_MAX_MINUTES / 60 };
  }
  return { min: INTERVAL_MIN_MINUTES, max: INTERVAL_MAX_MINUTES };
}

/** The range of an interval's number as the form's hint words it, for example "From 5 minutes to 7 days." */
export function intervalRangeText(unit: IntervalUnit): string {
  return unit === "hours"
    ? `From ${intervalRangeOf(unit).min} hour to 7 days.`
    : `From ${INTERVAL_MIN_MINUTES} minutes to 7 days.`;
}

/** An interval as the form shows it: whole hours when it is a whole number of them, else minutes. */
export function intervalFieldsOf(everyMinutes: number): { value: number; unit: IntervalUnit } {
  if (everyMinutes % 60 === 0) return { value: everyMinutes / 60, unit: "hours" };
  return { value: everyMinutes, unit: "minutes" };
}

/**
 * The form's starting values: the schedule's, or a new schedule's (daily at 08:00 on the loaded model, one kept
 * conversation, without the earlier runs as context). A stored schedule keeps what it stores.
 */
export function draftOf(schedule: DispatchSchedule | null): ScheduleDraft {
  const recurrence = schedule ? parseRecurrence(schedule.recurrence) : null;
  const interval =
    recurrence?.kind === "interval" ? intervalFieldsOf(recurrence.everyMinutes) : DEFAULT_INTERVAL;
  return {
    name: schedule?.name ?? "",
    goal: schedule?.goal ?? "",
    kind: recurrence?.kind ?? "daily",
    time: recurrence && recurrence.kind !== "interval" ? recurrence.time : DEFAULT_TIME,
    days: recurrence?.kind === "weekly" ? recurrence.days : [...WEEKDAYS],
    everyValue: interval.value,
    everyUnit: interval.unit,
    skillIds: schedule?.skillIds ?? [],
    modelId: schedule?.modelId ?? null,
    sameConversation: schedule?.sameConversation ?? true,
    useHistory: schedule?.useHistory ?? false,
    useMemory: schedule?.useMemory ?? true,
  };
}

/** The recurrence a draft describes. Weekdays are sorted and unique; an interval is stored in minutes. */
export function recurrenceOfDraft(draft: ScheduleDraft): Recurrence {
  if (draft.kind === "interval") {
    const everyMinutes = draft.everyUnit === "hours" ? draft.everyValue * 60 : draft.everyValue;
    return { kind: "interval", everyMinutes };
  }
  if (draft.kind === "weekly") {
    const days = [...new Set(draft.days)].sort((a, b) => a - b);
    return { kind: "weekly", days, time: draft.time };
  }
  return { kind: "daily", time: draft.time };
}

/** The problems with a draft's fields, checked the way the backend checks them. */
export function scheduleDraftErrors(draft: ScheduleDraft): ScheduleFieldErrors {
  return scheduleFieldErrors({
    name: draft.name,
    goal: draft.goal,
    recurrence: recurrenceOfDraft(draft),
    skillCount: draft.skillIds.length,
  });
}

/**
 * The next due time to save with. A disabled schedule keeps the one it had. An enabled one keeps its own when it was
 * already enabled with the same recurrence; otherwise (new, switched on, or the recurrence changed) the next run is
 * the first occurrence after `now`.
 */
export function nextRunOnSave(
  previous: DispatchSchedule | null,
  enabled: boolean,
  recurrence: Recurrence,
  now: number,
): number | null {
  if (!enabled) return previous?.nextRunAt ?? null;
  const serialised = serialiseRecurrence(recurrence);
  if (previous?.enabled && previous.nextRunAt !== null && previous.recurrence === serialised) {
    return previous.nextRunAt;
  }
  return nextRunAfter(recurrence, new Date(now));
}

/** The save input for the form. A new schedule is enabled; an edit keeps its on or off state. */
export function scheduleInputOf(
  draft: ScheduleDraft,
  schedule: DispatchSchedule | null,
  now: number,
): DispatchScheduleInput {
  const recurrence = recurrenceOfDraft(draft);
  const enabled = schedule?.enabled ?? true;
  return {
    id: schedule?.id ?? null,
    name: draft.name.trim(),
    goal: draft.goal.trim(),
    recurrence: serialiseRecurrence(recurrence),
    skillIds: draft.skillIds,
    modelId: draft.modelId,
    sameConversation: draft.sameConversation,
    // The earlier runs only count when the runs share a conversation; the form hides the switch otherwise.
    useHistory: draft.sameConversation && draft.useHistory,
    useMemory: draft.useMemory,
    enabled,
    nextRunAt: nextRunOnSave(schedule, enabled, recurrence, now),
  };
}

/** A stored schedule's input with its next due time and on or off state replaced. The other fields are kept. */
export function storedScheduleInput(
  schedule: DispatchSchedule,
  nextRunAt: number | null,
  enabled: boolean = schedule.enabled,
): DispatchScheduleInput {
  return {
    id: schedule.id,
    name: schedule.name,
    goal: schedule.goal,
    recurrence: schedule.recurrence,
    skillIds: schedule.skillIds,
    modelId: schedule.modelId,
    sameConversation: schedule.sameConversation,
    useHistory: schedule.useHistory,
    useMemory: schedule.useMemory,
    enabled,
    nextRunAt,
  };
}

/**
 * The input that switches a stored schedule on or off. Switching on sets its next due time from now; switching off
 * keeps it. A schedule whose recurrence cannot be read keeps its due time.
 */
export function scheduleToggleInput(
  schedule: DispatchSchedule,
  enabled: boolean,
  now: number,
): DispatchScheduleInput {
  const recurrence = parseRecurrence(schedule.recurrence);
  const nextRunAt = recurrence
    ? nextRunOnSave(schedule, enabled, recurrence, now)
    : schedule.nextRunAt;
  return storedScheduleInput(schedule, nextRunAt, enabled);
}

/** The model field's value for a model id: the loaded-model sentinel for null. */
export function modelValueOf(modelId: string | null): string {
  return modelId ?? LOADED_MODEL_VALUE;
}

/** The model id a model field's value stands for: null for the loaded model. */
export function modelIdOfValue(value: string): string | null {
  return value === LOADED_MODEL_VALUE ? null : value;
}
