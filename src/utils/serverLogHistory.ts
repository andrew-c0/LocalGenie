/**
 * Pure rules for choosing the day of the server log view. Days are local calendar days written
 * `YYYY-MM-DD`; parsing and formatting never go through UTC, so a day is the one the user sees.
 * No state and no I/O here.
 */

/** How many stored days the backend keeps and lists (`list_server_log_days`). */
export const LOG_HISTORY_DAYS = 7;

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** True for a string shaped like a `YYYY-MM-DD` day that exists (no 2026-02-31). */
export function isDayKey(value: string): boolean {
  return dayStart(value) !== null;
}

/** The local calendar day of a moment, as `YYYY-MM-DD`. */
export function localDayKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  return `${year}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** The local midnight that starts a day key, or null when the key is not a real day. */
export function dayStart(day: string): Date | null {
  const match = DAY_KEY.exec(day);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // The Date constructor rolls an impossible day over (Feb 31 becomes March 3); reject that.
  return localDayKey(date) === day ? date : null;
}

/** The day `delta` days after `day` (negative goes back), as a key. Null for a malformed key. */
export function shiftDay(day: string, delta: number): string | null {
  const start = dayStart(day);
  if (!start) return null;
  return localDayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + delta));
}

/**
 * The days the picker accepts, newest first: the days the backend lists (at most the last seven) plus today. Today is
 * always there because it is the live view, the default. Malformed keys are dropped.
 */
export function selectableDays(serverDays: readonly string[], today: string): string[] {
  const days = new Set(serverDays.filter(isDayKey).slice(0, LOG_HISTORY_DAYS));
  days.add(today);
  return [...days].sort().reverse();
}

/**
 * The day the view shows. `selected` is the stored past day, or null for today (the live view). A past day that is
 * no longer selectable (for example it dropped out of the list) falls back to today.
 */
export function shownDay(
  selected: string | null,
  today: string,
  selectable: readonly string[],
): string {
  if (selected === null || selected === today) return today;
  return selectable.includes(selected) ? selected : today;
}

/**
 * The days between the oldest selectable day and today that the picker must grey out (days with no stored lines).
 * The picker's own minimum and maximum bound the range; these are the gaps inside it.
 */
export function unselectableDaysInRange(selectable: readonly string[], today: string): Date[] {
  const oldest = selectable[selectable.length - 1];
  if (oldest === undefined) return [];
  const allowed = new Set(selectable);
  const gaps: Date[] = [];
  for (let day = oldest; day < today; ) {
    if (!allowed.has(day)) {
      const start = dayStart(day);
      if (start) gaps.push(start);
    }
    const next = shiftDay(day, 1);
    if (next === null) break;
    day = next;
  }
  return gaps;
}

/** Milliseconds from `now` to the next local midnight. Used to wake the view when the day changes. */
export function msUntilNextLocalMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** A day for people: `Today`, `Yesterday`, otherwise the date in the user's locale. */
export function formatLogDay(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === shiftDay(today, -1)) return "Yesterday";
  const start = dayStart(day);
  return start ? start.toLocaleDateString(undefined, { dateStyle: "medium" }) : day;
}

/** The time of a line as local `HH:MM:SS`. Always the same shape, whatever the locale. */
export function formatLogTime(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return "--:--:--";
  const date = new Date(timestamp);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}
