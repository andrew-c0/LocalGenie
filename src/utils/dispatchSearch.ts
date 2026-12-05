import type { DispatchTask } from "../types";
import { type DispatchTitles, dispatchTitle } from "./dispatchTask";

/** The query as it is matched: trimmed and lower-cased. An empty result means no search is on. */
export function normalizeQuery(query: string): string {
  return query.trim().toLocaleLowerCase();
}

/**
 * The Dispatch conversations whose title or first message contains the query, case-insensitively, in their
 * order. An empty query keeps every conversation.
 */
export function filterDispatchTasks(
  tasks: readonly DispatchTask[],
  query: string,
  titles: DispatchTitles,
): DispatchTask[] {
  const needle = normalizeQuery(query);
  if (needle === "") return [...tasks];
  return tasks.filter(
    (task) =>
      dispatchTitle(task, titles).toLocaleLowerCase().includes(needle) ||
      task.goal.toLocaleLowerCase().includes(needle),
  );
}
