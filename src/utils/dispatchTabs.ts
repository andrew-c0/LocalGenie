import type { DispatchSchedule, DispatchTask } from "../types";
import { ageLabel } from "./dispatchTime";

/** The two tabs of the Dispatch landing: the conversations started by hand, and the ones a schedule started. */
export type DispatchLandingTab = "conversations" | "scheduled";

/** True when a value is one of the landing's tabs (a TabList reports its value as a plain string). */
export function isLandingTab(value: unknown): value is DispatchLandingTab {
  return value === "conversations" || value === "scheduled";
}

/**
 * The moment a conversation last did something: its creation, or the start or end of its latest turn. A run that
 * goes into a kept conversation moves it on.
 */
export function latestActivityOf(task: DispatchTask): number {
  return Math.max(task.createdAt, task.startedAt ?? 0, task.finishedAt ?? 0);
}

/**
 * The conversations a tab lists: the ones with no schedule on Conversations, in the order given (the store keeps them
 * newest first); the ones a schedule started on Scheduled, by latest activity, so a conversation a schedule runs again
 * moves up.
 */
export function tasksOfTab(
  tasks: readonly DispatchTask[],
  tab: DispatchLandingTab,
): DispatchTask[] {
  const scheduled = tab === "scheduled";
  const shown = tasks.filter((task) => (task.scheduleId !== null) === scheduled);
  if (!scheduled) return shown;
  return [...shown].sort((a, b) => latestActivityOf(b) - latestActivityOf(a));
}

/**
 * How many scheduled conversations wait for the user (a tool needs approval, or the model asks something). The
 * Scheduled tab shows this count, and shows nothing when it is 0.
 */
export function scheduledNeedingYou(tasks: readonly DispatchTask[]): number {
  return tasksOfTab(tasks, "scheduled").filter((task) => task.status === "needs_you").length;
}

/** The schedule that started a conversation, when that schedule still exists; otherwise null. */
export function scheduleOf(
  scheduleId: string | null,
  schedules: readonly DispatchSchedule[],
): DispatchSchedule | null {
  if (scheduleId === null) return null;
  return schedules.find((schedule) => schedule.id === scheduleId) ?? null;
}

/** The meta-line label of a conversation whose schedule was deleted. */
export const DELETED_SCHEDULE_LABEL = "Schedule deleted";

/** The tooltip and accessible label of the mark on a conversation whose schedule was deleted. */
export const DELETED_SCHEDULE_NOTE =
  "The schedule was deleted. This conversation will not be updated again.";

/** The schedule list as the store holds it: whether it has been read, and the failure of the last read, if any. */
export interface ScheduleListState {
  loaded: boolean;
  loadError: unknown;
}

/**
 * True when a scheduled conversation's schedule was deleted, so nothing will update the conversation again. It is
 * decided only once the list has loaded without error: while the list loads, or after a failed load, no row is
 * flagged. A conversation started by hand never is.
 */
export function scheduleDeletedOf(
  task: DispatchTask,
  schedules: readonly DispatchSchedule[],
  list: ScheduleListState,
): boolean {
  const listReady = list.loaded && list.loadError === null;
  return listReady && task.scheduleId !== null && scheduleOf(task.scheduleId, schedules) === null;
}

/**
 * The detail line of a conversation row: the name of its schedule (while it exists), then the time. A conversation a
 * schedule keeps shows when its last run started; another shows its last activity. A conversation whose schedule was
 * deleted says so before its last activity.
 */
export function rowDetailOf(
  task: DispatchTask,
  schedule: DispatchSchedule | null,
  lastActivityAt: number,
  now: number,
  scheduleDeleted = false,
): string {
  const keptRunAt = schedule?.sameConversation && task.startedAt !== null ? task.startedAt : null;
  const when =
    keptRunAt !== null ? `Last run ${ageLabel(keptRunAt, now)}` : ageLabel(lastActivityAt, now);
  if (scheduleDeleted) return `${DELETED_SCHEDULE_LABEL} · ${ageLabel(lastActivityAt, now)}`;
  return schedule ? `${schedule.name} · ${when}` : when;
}
