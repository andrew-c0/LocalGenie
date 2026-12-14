import { getPreference, setPreference } from "./database";

/** The saved "Show reply statistics" switch. Missing reads as on, the default. */
export const SHOW_REPLY_STATS_KEY = "show_reply_stats";

/** The saved switch. Null when it was never set; the store reads null as on. */
export function loadShowReplyStats(): Promise<boolean | null> {
  return getPreference<boolean>(SHOW_REPLY_STATS_KEY);
}

/** Saves the switch as a preference. */
export function saveShowReplyStats(show: boolean): Promise<void> {
  return setPreference(SHOW_REPLY_STATS_KEY, show, "boolean");
}
