import { useEffect, useMemo, useState } from "react";
import { useSpeechHubStore } from "../../../stores/speechHubStore";
import type { SpeechHubRelease } from "../../../types";
import {
  DEFAULT_SPEECH_HUB_SORT,
  SPEECH_HUB_PAGE_SIZE,
  type SpeechHubSort,
  type SpeechHubTool,
  shapeSpeechHubReleases,
  speechHubToolInfoOf,
} from "../../../utils/speechHub";

/** The speech list on screen: its rows, the search, sort and paging that pick them, and the read state. This is what `useSpeechHubBrowse` returns. */
export interface SpeechHubBrowseState {
  /** The rows of the pages shown: the matches of the search, in sort order. */
  shown: SpeechHubRelease[];
  /** More matches are behind "Load more". */
  hasMore: boolean;
  /** The first read has not finished and has not failed: a skeleton stands for the rows. */
  isLoading: boolean;
  /** Why the list did not read, or null. */
  error: string | null;
  query: string;
  setQuery: (query: string) => void;
  sort: SpeechHubSort;
  setSort: (sort: SpeechHubSort) => void;
  loadMore: () => void;
  /** Reads the list again from GitHub. */
  retry: () => void;
}

/**
 * One speech tool's list. The whole list is read once (the store keeps it, and reads it when it is not read yet);
 * the search, the sort and the paging happen here. A new search or sort starts again at the first page.
 */
export function useSpeechHubBrowse(tool: SpeechHubTool): SpeechHubBrowseState {
  const kind = speechHubToolInfoOf(tool).kind;
  const list = useSpeechHubStore((s) => s.lists[kind]);
  const load = useSpeechHubStore((s) => s.load);
  const loadIfNeeded = useSpeechHubStore((s) => s.loadIfNeeded);
  const { releases, error } = list;
  const [query, setQueryText] = useState("");
  const [sort, setSortValue] = useState<SpeechHubSort>(DEFAULT_SPEECH_HUB_SORT);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    loadIfNeeded(kind);
  }, [kind, loadIfNeeded]);

  const matches = useMemo(
    () => shapeSpeechHubReleases(releases ?? [], { query, sort }),
    [releases, query, sort],
  );
  const shownCount = pages * SPEECH_HUB_PAGE_SIZE;

  return {
    shown: matches.slice(0, shownCount),
    hasMore: matches.length > shownCount,
    isLoading: releases === null && error === null,
    error,
    query,
    setQuery: (value) => {
      setQueryText(value);
      setPages(1);
    },
    sort,
    setSort: (value) => {
      setSortValue(value);
      setPages(1);
    },
    loadMore: () => setPages((count) => count + 1),
    retry: () => void load(kind, true),
  };
}
