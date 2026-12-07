/**
 * The recurrence of a Dispatch schedule: when it runs, in the user's local time. Pure functions only. The
 * scheduler, the list and the form all read the same rules, so a schedule that a form saved is read the same way
 * everywhere.
 */

/** How a schedule repeats. Times are local "HH:MM"; weekdays run from 0 (Sunday) to 6 (Saturday). */
export type Recurrence =
  | { kind: "daily"; time: string }
  | { kind: "weekly"; days: number[]; time: string }
  | { kind: "interval"; everyMinutes: number };

/** The shortest interval a schedule may repeat at: 5 minutes. */
export const INTERVAL_MIN_MINUTES = 5;
/** The longest interval: 7 days. */
export const INTERVAL_MAX_MINUTES = 10080;
/** The longest recurrence text the backend keeps, in characters. */
export const RECURRENCE_MAX_CHARS = 500;
/**
 * How long after its due time a run may still start. A run due longer ago than this counts as missed: the app
 * was closed or the computer asleep. A hidden window's timers may run about once a minute, which the grace allows.
 */
export const RUN_GRACE_MS = 5 * 60 * 1000;

/** What the scheduler does with a schedule's due time. */
export type RunDisposition = "not-due" | "run" | "missed";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** The problem with a recurrence, as the text to show, or null when it is valid. */
export function recurrenceProblem(recurrence: Recurrence): string | null {
  if (recurrence.kind === "interval") {
    const { everyMinutes } = recurrence;
    const valid =
      Number.isInteger(everyMinutes) &&
      everyMinutes >= INTERVAL_MIN_MINUTES &&
      everyMinutes <= INTERVAL_MAX_MINUTES;
    return valid ? null : `Repeat every ${INTERVAL_MIN_MINUTES} minutes to 7 days.`;
  }
  if (!TIME_PATTERN.test(recurrence.time)) return "Pick a time as HH:MM.";
  if (recurrence.kind === "weekly") {
    if (recurrence.days.length === 0) return "Pick at least one day.";
    const validDays = recurrence.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6);
    if (!validDays) return "Pick days from Sunday to Saturday.";
  }
  return null;
}

/** The recurrence as the JSON text the backend stores. */
export function serialiseRecurrence(recurrence: Recurrence): string {
  return JSON.stringify(recurrence);
}

/** The recurrence a stored text holds, or null when the text is not a valid recurrence. */
export function parseRecurrence(text: string): Recurrence | null {
  if (text.length > RECURRENCE_MAX_CHARS) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const recurrence = recurrenceFromValue(value);
  if (recurrence === null) return null;
  return recurrenceProblem(recurrence) === null ? recurrence : null;
}

/** The fields of a parsed JSON value read as a recurrence, without the range checks. */
function recurrenceFromValue(value: unknown): Recurrence | null {
  if (typeof value !== "object" || value === null) return null;
  const fields: Record<string, unknown> = { ...value };
  if (fields.kind === "daily" && typeof fields.time === "string") {
    return { kind: "daily", time: fields.time };
  }
  if (fields.kind === "weekly" && typeof fields.time === "string" && Array.isArray(fields.days)) {
    const days: unknown[] = fields.days;
    const numbers = days.filter((day): day is number => typeof day === "number");
    if (numbers.length !== days.length) return null;
    return { kind: "weekly", days: numbers, time: fields.time };
  }
  if (fields.kind === "interval" && typeof fields.everyMinutes === "number") {
    return { kind: "interval", everyMinutes: fields.everyMinutes };
  }
  return null;
}

/** A recurrence in words for a row or the form, for example "Every day at 08:00" or "Mon, Wed at 18:30". */
export function describeRecurrence(recurrence: Recurrence): string {
  if (recurrence.kind === "daily") return `Every day at ${recurrence.time}`;
  if (recurrence.kind === "weekly") {
    const names = sortedDays(recurrence.days).map((day) => DAY_NAMES[day]);
    return `${names.join(", ")} at ${recurrence.time}`;
  }
  return describeInterval(recurrence.everyMinutes);
}

function describeInterval(everyMinutes: number): string {
  if (everyMinutes % 60 === 0) {
    const hours = everyMinutes / 60;
    return hours === 1 ? "Every hour" : `Every ${hours} hours`;
  }
  return `Every ${everyMinutes} minutes`;
}

/** The distinct weekdays in order from Sunday. */
function sortedDays(days: readonly number[]): number[] {
  return [...new Set(days)].sort((a, b) => a - b);
}

/**
 * The first due time strictly after `from`, in epoch ms. A daily or weekly time is a local clock time: it is built
 * from the local date fields, so a month end or a DST change keeps the clock time (a time that does not exist that
 * day moves forward, as the engine places it). An interval counts from `from` as an elapsed span.
 */
export function nextRunAfter(recurrence: Recurrence, from: Date): number {
  if (recurrence.kind === "interval") {
    return from.getTime() + recurrence.everyMinutes * MINUTE_MS;
  }
  const hours = Number(recurrence.time.slice(0, 2));
  const minutes = Number(recurrence.time.slice(3, 5));
  const days = recurrence.kind === "weekly" ? recurrence.days : null;
  // A valid weekly recurrence matches a weekday within seven days; the eighth day is only a bound.
  for (let offset = 0; offset <= 8; offset += 1) {
    const candidate = new Date(
      from.getFullYear(),
      from.getMonth(),
      from.getDate() + offset,
      hours,
      minutes,
      0,
      0,
    );
    const onDay = days === null || days.includes(candidate.getDay());
    if (onDay && candidate.getTime() > from.getTime()) return candidate.getTime();
  }
  return from.getTime() + 7 * DAY_MS;
}

/**
 * What the scheduler does with a due time. Not yet due, due and within the grace window (run), or due longer ago
 * than the grace (missed: nothing is made up). A null due time is not due.
 */
export function runDisposition(
  nextRunAt: number | null,
  now: number,
  graceMs: number,
): RunDisposition {
  if (nextRunAt === null || now < nextRunAt) return "not-due";
  return now - nextRunAt <= graceMs ? "run" : "missed";
}

/**
 * A due or run time for a row, relative to `now`: "Today 08:00", "Tomorrow 08:00", "Yesterday 18:30", a weekday
 * within the week ("Mon 08:00"), or a date ("Dec 12 08:00").
 */
export function describeScheduleTime(timestamp: number, now: number): string {
  const target = new Date(timestamp);
  const dayOffset = Math.round((startOfLocalDay(target) - startOfLocalDay(new Date(now))) / DAY_MS);
  const clock = `${pad(target.getHours())}:${pad(target.getMinutes())}`;
  if (dayOffset === 0) return `Today ${clock}`;
  if (dayOffset === 1) return `Tomorrow ${clock}`;
  if (dayOffset === -1) return `Yesterday ${clock}`;
  if (dayOffset > 1 && dayOffset < 7) {
    return `${DAY_NAMES[target.getDay()]} ${clock}`;
  }
  const date = target.toLocaleDateString([], { month: "short", day: "numeric" });
  return `${date} ${clock}`;
}

/** Midnight of the local day of `date`, in epoch ms. */
function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}
