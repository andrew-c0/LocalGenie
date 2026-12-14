import type { ConversationEntry } from "./conversationEntries";

/** The cards under the last conversation on a landing page: at most this many. */
export const LANDING_RECENT_MAX = 4;

/** What a landing page shows: the last conversation, and the pinned and recent ones under it. */
export interface LandingPicks {
  /** The most recently active conversation, or null when there are none. */
  latest: ConversationEntry | null;
  /** Pinned first, then most recent first, without `latest`. At most LANDING_RECENT_MAX. */
  recent: ConversationEntry[];
}

/**
 * The landing picks of a list of conversations. The latest one is the most recently active, whether pinned or not, and
 * is not repeated among the recent ones. Ties keep the list's order.
 */
export function landingPicksOf(entries: readonly ConversationEntry[]): LandingPicks {
  if (entries.length === 0) return { latest: null, recent: [] };
  const latest = entries.reduce((best, entry) => (entry.updatedAt > best.updatedAt ? entry : best));
  const recent = entries
    .filter((entry) => entry.id !== latest.id)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
    .slice(0, LANDING_RECENT_MAX);
  return { latest, recent };
}
