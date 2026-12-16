import { useMemo, useState } from "react";

/** The search and sort a browse list applies, and the page it shows. */
export interface ListBrowseOptions<T, S extends string> {
  /** The whole list, or null until it has been read. */
  items: readonly T[] | null;
  /** The rows that pass the search, in sort order. Must be a stable function (defined outside the component). */
  shape: (items: readonly T[], options: { query: string; sort: S }) => T[];
  defaultSort: S;
  /** Rows shown per page; "Load more" adds one page. */
  pageSize: number;
}

/** The rows on screen and the controls that change them. */
export interface ListBrowse<T, S extends string> {
  /** The rows of the pages shown. */
  shown: T[];
  /** More rows are behind "Load more". */
  hasMore: boolean;
  query: string;
  setQuery: (query: string) => void;
  sort: S;
  setSort: (sort: S) => void;
  loadMore: () => void;
}

/**
 * Searches, sorts and pages a list the browser already holds. A new search or sort starts again at the first page.
 * The list itself is read elsewhere (its store); this only shapes it.
 */
export function useListBrowse<T, S extends string>({
  items,
  shape,
  defaultSort,
  pageSize,
}: ListBrowseOptions<T, S>): ListBrowse<T, S> {
  const [query, setQueryText] = useState("");
  const [sort, setSortValue] = useState<S>(defaultSort);
  const [pages, setPages] = useState(1);

  const matches = useMemo(() => shape(items ?? [], { query, sort }), [items, query, sort, shape]);
  const shownCount = pages * pageSize;

  return {
    shown: matches.slice(0, shownCount),
    hasMore: matches.length > shownCount,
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
  };
}
