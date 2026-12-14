/** A run of list items that share a date heading. */
export interface DateGroup<T> {
  key: string;
  label: string;
  items: T[];
}

const DAY_MS = 86_400_000;

/** Days back from today that still count as "This week" (the two days before are "Today" and "Yesterday"). */
const WEEK_DAYS = 7;

/** Midnight of the local day of a moment, in epoch ms. */
function startOfDay(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Whole local days from `at` to `now`. Zero for a moment today, and negative for one in the future. */
export function dayDistance(at: number, now: number): number {
  return Math.round((startOfDay(now) - startOfDay(at)) / DAY_MS);
}

/**
 * The heading of a moment in a history list: "Today", "Yesterday", "This week" for the five days before those, then the
 * month. The month carries its year when it is not the current one, for example "March" or "March 2024". A future
 * moment counts as today.
 */
export function dateGroupOf(
  at: number,
  now: number,
  locale: string | undefined = undefined,
): { key: string; label: string } {
  const days = dayDistance(at, now);
  if (days <= 0) return { key: "today", label: "Today" };
  if (days === 1) return { key: "yesterday", label: "Yesterday" };
  if (days < WEEK_DAYS) return { key: "week", label: "This week" };
  const date = new Date(at);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  const label = date.toLocaleDateString(locale, {
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return { key: `month-${date.getFullYear()}-${date.getMonth()}`, label };
}

/**
 * The items split into date groups, in the order the groups first appear. The items are kept in their order inside a
 * group, so a list already newest first stays newest first.
 */
export function groupByDate<T>(
  items: readonly T[],
  timeOf: (item: T) => number,
  now: number,
  locale?: string,
): DateGroup<T>[] {
  const groups = new Map<string, DateGroup<T>>();
  for (const item of items) {
    const { key, label } = dateGroupOf(timeOf(item), now, locale);
    const group = groups.get(key) ?? { key, label, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()];
}
