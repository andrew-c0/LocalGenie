import type { DispatchTask } from "../types";

/**
 * What the Dispatch sidebar item shows: a count of the conversations that work, in the attention colour when one
 * needs the user, and the tooltip that names both. Null when no conversation works or waits.
 */
export interface DispatchBadge {
  count: number;
  /** True when a conversation waits for the user (`needs_you`). */
  attention: boolean;
  tooltip: string;
}

/**
 * The Dispatch badge of a set of conversations. Working means running or queued. The count is the working ones,
 * or the ones that need the user when none works. The tooltip reads for example "2 working, 1 needs you".
 */
export function dispatchBadgeOf(tasks: readonly DispatchTask[]): DispatchBadge | null {
  const working = tasks.filter(
    (task) => task.status === "running" || task.status === "queued",
  ).length;
  const needsYou = tasks.filter((task) => task.status === "needs_you").length;
  if (working === 0 && needsYou === 0) return null;
  const parts = [
    working > 0 ? `${working} working` : null,
    needsYou > 0 ? `${needsYou} needs you` : null,
  ];
  return {
    count: working > 0 ? working : needsYou,
    attention: needsYou > 0,
    tooltip: parts.filter((part) => part !== null).join(", "),
  };
}
