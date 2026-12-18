/** The quiet time after the last keystroke before the backend search runs. */
export const MESSAGE_SEARCH_DELAY_MS = 250;

/** The answer of one backend search: the query it was for, and the ids it found or that it failed. */
export interface MessageSearchOutcome {
  query: string;
  sessionIds: ReadonlySet<string>;
  failed: boolean;
}

/** What a history page uses from the search: the session ids that match, and whether the search failed. */
export interface MessageSearchState {
  sessionIds: ReadonlySet<string>;
  failed: boolean;
}

/** The state before any search: no ids and no failure. */
export const NO_MESSAGE_SEARCH: MessageSearchState = { sessionIds: new Set(), failed: false };

/**
 * Runs the backend search for a query after the quiet time, and reports its outcome. Returns the cancel function:
 * after it, nothing is reported, so a result for a query the user has moved on from is never shown.
 * A failed search reports `failed` with no ids; the page then matches the titles and loaded text only.
 */
export function startMessageSearch(
  query: string,
  search: (query: string) => Promise<string[]>,
  report: (outcome: MessageSearchOutcome) => void,
  delayMs: number = MESSAGE_SEARCH_DELAY_MS,
): () => void {
  let cancelled = false;
  const timer = setTimeout(() => {
    search(query).then(
      (ids) => {
        if (!cancelled) report({ query, sessionIds: new Set(ids), failed: false });
      },
      () => {
        if (!cancelled) report({ query, sessionIds: new Set(), failed: true });
      },
    );
  }, delayMs);
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}

/**
 * The search state for the query on screen. An outcome for another query, or none yet, reads as no ids: the page
 * shows the title and loaded-text matches until the search for this query answers. A blank query has no search.
 */
export function messageSearchStateFor(
  outcome: MessageSearchOutcome | null,
  trimmedQuery: string,
): MessageSearchState {
  if (trimmedQuery === "" || outcome === null || outcome.query !== trimmedQuery) {
    return NO_MESSAGE_SEARCH;
  }
  return { sessionIds: outcome.sessionIds, failed: outcome.failed };
}
