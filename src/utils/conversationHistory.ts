import type { ConversationEntry } from "./conversationEntries";

/** The filters of the chat history page: one value each, the first is the default. */
export const CHAT_HISTORY_FILTERS = [
  { value: "all", label: "All" },
  { value: "pinned", label: "Pinned" },
  { value: "files", label: "With files" },
] as const;

type ChatHistoryFilter = (typeof CHAT_HISTORY_FILTERS)[number]["value"];

/** The filters of the Dispatch history page. `running` is a turn in progress ("Working"). */
export const DISPATCH_HISTORY_FILTERS = [
  { value: "all", label: "All" },
  { value: "pinned", label: "Pinned" },
  { value: "needs_you", label: "Needs you" },
  { value: "running", label: "Working" },
] as const;

type DispatchHistoryFilter = (typeof DISPATCH_HISTORY_FILTERS)[number]["value"];

/** True when a chat entry is shown under a history filter. */
export function keepsChatEntry(entry: ConversationEntry, filter: ChatHistoryFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "pinned":
      return entry.pinned;
    case "files":
      return entry.hasFiles;
  }
}

/** True when a Dispatch entry is shown under a history filter. */
export function keepsDispatchEntry(
  entry: ConversationEntry,
  filter: DispatchHistoryFilter,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "pinned":
      return entry.pinned;
    case "needs_you":
      return entry.status === "needs_you";
    case "running":
      return entry.status === "running";
  }
}

/** The search as it is matched: trimmed and lower-cased. An empty result means no search is on. */
export function normalizeQuery(query: string): string {
  return query.trim().toLocaleLowerCase();
}

/**
 * The entries a history page lists: those the filter keeps and whose title or text contains the query, in their order.
 * An entry also matches when its session is in `matchedSessionIds`, the backend's search over the messages that are
 * not loaded. An empty query keeps every entry the filter keeps.
 */
export function filterConversations(
  entries: readonly ConversationEntry[],
  query: string,
  keeps: (entry: ConversationEntry) => boolean,
  matchedSessionIds: ReadonlySet<string> = new Set(),
): ConversationEntry[] {
  const needle = normalizeQuery(query);
  return entries.filter(
    (entry) =>
      keeps(entry) &&
      (needle === "" ||
        entry.searchText.includes(needle) ||
        matchedSessionIds.has(entry.sessionId)),
  );
}
