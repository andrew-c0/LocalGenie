import { invoke } from "@tauri-apps/api/core";
import type { HistoryHit } from "../types";

/** What one `search_history` call asks for: the query, the conversation to leave out, and the most hits. */
export interface HistorySearch {
  query: string;
  excludeSessionId: string | null;
  limit: number;
}

/**
 * Finds the notes and answers of Dispatch conversations that match the query, newest first. The conversation named
 * by `excludeSessionId` is left out. Rejects with the backend's reason when the search fails.
 */
export async function searchDispatchHistory(search: HistorySearch): Promise<HistoryHit[]> {
  return invoke("dispatch_history_search", {
    query: search.query,
    excludeSessionId: search.excludeSessionId,
    limit: search.limit,
  });
}
