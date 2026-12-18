import { useEffect, useState } from "react";
import { searchConversationIds } from "../services/database";
import {
  type MessageSearchOutcome,
  type MessageSearchState,
  messageSearchStateFor,
  startMessageSearch,
} from "../utils/messageSearch";

/**
 * The conversations whose messages contain the query, from the backend, for a history search. The search waits for a
 * quiet moment after each keystroke, and an answer for a query that has since changed is dropped. Blank text sends
 * nothing. A failed search gives no ids and `failed`, so the page keeps the title and loaded-text matches.
 */
export function useMessageSearchIds(query: string): MessageSearchState {
  const trimmed = query.trim();
  const [outcome, setOutcome] = useState<MessageSearchOutcome | null>(null);

  useEffect(() => {
    if (trimmed === "") return undefined;
    return startMessageSearch(trimmed, searchConversationIds, setOutcome);
  }, [trimmed]);

  return messageSearchStateFor(outcome, trimmed);
}
