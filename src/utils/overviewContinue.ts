import type { DispatchStatus } from "../types";
import { type ConversationEntry, sortNewestFirst } from "./conversationEntries";
import { statusIconOf } from "./dispatchStatus";
import { ageLabel } from "./dispatchTime";

/** The conversations under "Continue where you left off": at most this many. */
export const CONTINUE_MAX = 3;

/** The Dispatch statuses a card names instead of the time: the conversation is still doing something. */
const LIVE_STATUSES: ReadonlySet<DispatchStatus> = new Set<DispatchStatus>([
  "queued",
  "running",
  "needs_you",
  "interrupted",
]);

/**
 * The most recently active conversations across Chat and Dispatch, newest first. One that waits on the user is left
 * out, since it is already under "Needs you", and so is a scheduled run, which "Recent activity" lists.
 */
export function continueEntriesOf(entries: readonly ConversationEntry[]): ConversationEntry[] {
  const own = entries.filter((entry) => entry.status !== "needs_you" && entry.scheduleId === null);
  return sortNewestFirst(own).slice(0, CONTINUE_MAX);
}

/**
 * The muted line of a continue card. A chat says how long ago it was active. A Dispatch conversation that is still
 * live says its status ("Dispatch · working"); a finished one says how long ago it was active.
 */
export function continueMetaOf(entry: ConversationEntry, now: number): string {
  if (entry.status === null) return `Chat · ${ageLabel(entry.updatedAt, now)}`;
  if (LIVE_STATUSES.has(entry.status)) {
    return `Dispatch · ${statusIconOf(entry.status).label.toLowerCase()}`;
  }
  return `Dispatch · ${ageLabel(entry.updatedAt, now)}`;
}

/** The address a continue card opens: the chat, or the Dispatch conversation. */
export function continueRouteOf(entry: ConversationEntry): string {
  const kind = entry.status === null ? "chat" : "dispatch";
  return `/${kind}/${encodeURIComponent(entry.id)}`;
}
