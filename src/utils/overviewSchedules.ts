import type { DispatchSchedule } from "../types";

/** The scheduled runs under "Coming up": at most this many. */
export const COMING_UP_MAX = 3;

/** A schedule with the moment its next run is due (epoch ms). */
export interface UpcomingRun {
  schedule: DispatchSchedule;
  at: number;
}

/**
 * The next runs of the enabled schedules that have one, the soonest first, at most `max`. A schedule that is off has no
 * run coming.
 */
export function upcomingRunsOf(
  schedules: readonly DispatchSchedule[],
  max: number = COMING_UP_MAX,
): UpcomingRun[] {
  return schedules
    .flatMap((schedule) =>
      schedule.enabled && schedule.nextRunAt !== null ? [{ schedule, at: schedule.nextRunAt }] : [],
    )
    .sort((a, b) => a.at - b.at)
    .slice(0, max);
}
