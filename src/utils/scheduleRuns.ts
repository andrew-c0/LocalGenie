import type { DispatchSchedule } from "../types";
import type { ConversationEntry } from "./conversationEntries";
import { describeScheduleTime } from "./dispatchSchedule";
import type { StatusKey } from "./dispatchStatus";

/** The tooltip and accessible label of the mark on a run whose schedule was deleted. */
export const DELETED_SCHEDULE_NOTE =
  "The schedule was deleted. This conversation will not be updated again.";

/** The schedule list as the store holds it: whether it has been read, and the failure of the last read, if any. */
export interface ScheduleListState {
  loaded: boolean;
  loadError: unknown;
}

/** The schedule a run started, when it still exists; otherwise null. */
export function scheduleOf(
  scheduleId: string | null,
  schedules: readonly DispatchSchedule[],
): DispatchSchedule | null {
  if (scheduleId === null) return null;
  return schedules.find((schedule) => schedule.id === scheduleId) ?? null;
}

/**
 * True when a conversation's schedule was deleted, so nothing will update it again. Decided only once the schedule list
 * has loaded without error: while it loads, or after a failed read, no run is flagged. A run started by hand never is.
 */
export function scheduleDeletedOf(
  scheduleId: string | null,
  schedules: readonly DispatchSchedule[],
  list: ScheduleListState,
): boolean {
  const listReady = list.loaded && list.loadError === null;
  return listReady && scheduleId !== null && scheduleOf(scheduleId, schedules) === null;
}

/** The runs of one schedule, in the order given (newest first). */
export function runsOfSchedule(
  entries: readonly ConversationEntry[],
  scheduleId: string,
): ConversationEntry[] {
  return entries.filter((entry) => entry.scheduleId === scheduleId);
}

/** The runs whose schedule was deleted, in the order given. */
export function deletedScheduleRunsOf(
  entries: readonly ConversationEntry[],
  schedules: readonly DispatchSchedule[],
  list: ScheduleListState,
): ConversationEntry[] {
  return entries.filter((entry) => scheduleDeletedOf(entry.scheduleId, schedules, list));
}

/** The first run that waits for the user (a tool needs approval, or the model asks something), or null. */
export function waitingRunOf(runs: readonly ConversationEntry[]): ConversationEntry | null {
  return runs.find((run) => run.status === "needs_you") ?? null;
}

/** A schedule's state on its card and its header: its status icon, and the run it is about, when there is one. */
export interface ScheduleState {
  status: StatusKey;
  run: ConversationEntry | null;
}

/**
 * The state of a schedule from its runs, the newest first. A run that waits for the user wins, even on an off schedule.
 * Then an off schedule is Off. Then the newest run's status ("Working", "Ready", ...). A schedule that never ran is
 * Not run yet.
 */
export function scheduleStateOf(
  schedule: DispatchSchedule,
  runs: readonly ConversationEntry[],
): ScheduleState {
  const waiting = waitingRunOf(runs);
  if (waiting) return { status: "needs_you", run: waiting };
  if (!schedule.enabled) return { status: "off", run: null };
  const latest = runs[0] ?? null;
  if (latest?.status) return { status: latest.status, run: latest };
  return { status: "not_run", run: null };
}

/** How many schedules the Dispatch landing shows. The rest are under "Manage schedules". */
export const LANDING_SCHEDULES_MAX = 4;

/** The newest activity of a schedule's runs (epoch ms), or null when it never ran. */
function latestRunAtOf(runs: readonly ConversationEntry[]): number | null {
  if (runs.length === 0) return null;
  return Math.max(...runs.map((run) => run.updatedAt));
}

/**
 * The schedules the Dispatch landing shows, in its order: a schedule with a run that waits for the user first, then by
 * its most recent run, newest first, and the schedules that never ran last. Ties keep the given order. At most
 * LANDING_SCHEDULES_MAX.
 */
export function landingSchedulesOf(
  schedules: readonly DispatchSchedule[],
  entries: readonly ConversationEntry[],
): DispatchSchedule[] {
  return schedules
    .map((schedule) => {
      const runs = runsOfSchedule(entries, schedule.id);
      return {
        schedule,
        waiting: waitingRunOf(runs) !== null,
        latestAt: latestRunAtOf(runs),
      };
    })
    .sort((a, b) => {
      if (a.waiting !== b.waiting) return a.waiting ? -1 : 1;
      if (a.latestAt === b.latestAt) return 0;
      if (a.latestAt === null) return 1;
      if (b.latestAt === null) return -1;
      return b.latestAt - a.latestAt;
    })
    .slice(0, LANDING_SCHEDULES_MAX)
    .map((item) => item.schedule);
}

/** The next run in words: when it is due, that the schedule is off, or that none is set yet. */
export function nextRunLabel(schedule: DispatchSchedule, now: number): string {
  if (!schedule.enabled) return "Off: no runs";
  if (schedule.nextRunAt === null) return "Next run not set yet";
  return `Next run ${describeScheduleTime(schedule.nextRunAt, now)}`;
}

/**
 * Where a schedule's card on the Dispatch landing leads: the run that waits for the user when there is one, so it is
 * reached in one click; otherwise the schedules page with that schedule's entry expanded.
 */
export function scheduleOpenPathOf(scheduleId: string, runs: readonly ConversationEntry[]): string {
  const waiting = waitingRunOf(runs);
  if (waiting) return `/dispatch/${encodeURIComponent(waiting.id)}`;
  return `/dispatch/schedules?schedule=${encodeURIComponent(scheduleId)}`;
}
