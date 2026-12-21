/**
 * Dates and times shown in the UI. Every formatter passes `undefined` as the locale, so the text follows the
 * device's language, date order and 12/24-hour setting. Do not add fixed patterns here.
 * Invalid or missing input gives `null`; a caller renders nothing or its own fallback.
 */

/** Epoch milliseconds, an ISO string or a Date. */
export type TimeInput = number | string | Date;

function validDate(at: TimeInput | null | undefined): Date | null {
  if (at === null || at === undefined || at === "") return null;
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatWith(
  at: TimeInput | null | undefined,
  options: Intl.DateTimeFormatOptions,
): string | null {
  const date = validDate(at);
  return date ? new Intl.DateTimeFormat(undefined, options).format(date) : null;
}

/** A clock time without seconds, for example `2:05 PM` or `14:05`, in the device's setting. */
export function formatClockTime(at: TimeInput | null | undefined): string | null {
  return formatWith(at, { hour: "numeric", minute: "2-digit" });
}

/** A clock time with seconds, for example `2:05:07 PM` or `14:05:07`, in the device's setting. */
export function formatClockTimeWithSeconds(at: TimeInput | null | undefined): string | null {
  return formatWith(at, { hour: "numeric", minute: "2-digit", second: "2-digit" });
}

/** A calendar date, for example `Dec 20, 2026`. */
export function formatDate(at: TimeInput | null | undefined): string | null {
  return formatWith(at, { dateStyle: "medium" });
}

/** A date with a short month and day, for example `Dec 20`. The year is added when `withYear` is set. */
export function formatMonthDay(at: TimeInput | null | undefined, withYear = false): string | null {
  return formatWith(
    at,
    withYear
      ? { month: "short", day: "numeric", year: "numeric" }
      : { month: "short", day: "numeric" },
  );
}

/** A date and a clock time, for example `Dec 20, 2026, 2:05 PM`. */
export function formatDateTime(at: TimeInput | null | undefined): string | null {
  return formatWith(at, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * A stored schedule time, `HH:MM` in local time, shown as a clock time in the device's setting (for example `8:00 AM`).
 * Returns the input unchanged when it is not an `HH:MM` text.
 */
export function formatHourMinute(time: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return time;
  const date = new Date(2000, 0, 1, Number(match[1]), Number(match[2]));
  return formatClockTime(date) ?? time;
}
