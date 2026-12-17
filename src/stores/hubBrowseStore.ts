import { create, type StoreApi, type UseBoundStore } from "zustand";
import { type HubModel, type HubQuery, type HubSort, listHubModels } from "../services/hubApi";
import { HUB_PAGE_SIZE } from "../utils/hubList";
import type { BaseRelation } from "../utils/hubModelInfo";

const PAGE_SIZE = HUB_PAGE_SIZE;
/** Debounce window for rapid filter/search changes before refetching. */
const REFRESH_DEBOUNCE_MS = 300;
/** How long a cached result stays fresh before a background revalidation. */
const CACHE_TTL_MS = 60_000;

/** The facet filters of the browse panel. Every field except `baseOnly` is sent to the Hub. */
interface HubFacetFilters {
  /** Pipeline id, e.g. `text-generation`. */
  task: string | null;
  library: string | null;
  /** Licence id, e.g. `apache-2.0`. */
  license: string | null;
  /** Quantisation bits picked from 4 and 8. */
  quantBits: number[];
  /** Parameter bounds in billions. Null is open-ended. */
  paramMin: number | null;
  paramMax: number | null;
  /** Model tree: the relation used with `baseRepo`. */
  baseRelation: BaseRelation;
  /** Base repo id. The tree filter applies only when this is set. */
  baseRepo: string;
  /** Hide models that have a base model. Applied to the loaded page, not sent to the Hub. */
  baseOnly: boolean;
}

const DEFAULT_FACETS: HubFacetFilters = {
  task: null,
  library: null,
  license: null,
  quantBits: [],
  paramMin: null,
  paramMax: null,
  baseRelation: "quantized",
  baseRepo: "",
  baseOnly: false,
};

/** What one browse instance searches for. The Hugging Face tab uses none of these; a page of its own sets them. */
export interface HubBrowseOptions {
  /** The search sent while the search text is empty. Empty means no search. */
  defaultSearch?: string;
  /** Tags every query carries, such as a pipeline. The facet filters add to them. */
  fixedTags?: string[];
  /** List each repo's files with its models (`siblings`), for a page that checks them. */
  withSiblings?: boolean;
}

interface HubBrowseState {
  search: string;
  sort: HubSort;
  ascending: boolean;
  facets: HubFacetFilters;
  /** Show only GGUF models (library:gguf). */
  ggufOnly: boolean;
  setGgufOnly: (v: boolean) => void;
  models: HubModel[];
  nextCursor: string | null;
  isLoading: boolean;
  isFetchingMore: boolean;
  /** A filter changed while a page was loading; the next refresh runs once that load ends. */
  refreshQueued: boolean;
  /** Why the first page did not load. The list stays empty when this is set. */
  error: string | null;
  /** Why the next page did not load. The loaded list stays on screen when this is set. */
  loadMoreError: string | null;

  setSearch: (search: string) => void;
  setSort: (sort: HubSort) => void;
  toggleAscending: () => void;
  /** Set one facet. Every facet except `baseOnly` refetches the first page. */
  setFacet: <K extends keyof HubFacetFilters>(key: K, value: HubFacetFilters[K]) => void;
  clearFacets: () => void;
  /** Reset pagination and fetch the first page. */
  refresh: () => Promise<void>;
  /** Fetch the next page using the stored cursor. */
  fetchMore: () => Promise<void>;
}

/** One browse state: the hook a page reads. Each page has its own instance. */
export type HubBrowseStore = UseBoundStore<StoreApi<HubBrowseState>>;

/** Fields a query is built from. */
type QueryFields = Pick<HubBrowseState, "search" | "sort" | "ascending" | "ggufOnly"> & {
  facets: HubFacetFilters;
};

/** The query for a search: the same for the first page and the next pages. */
function queryFor(s: QueryFields, options: HubBrowseOptions, cursor?: string): HubQuery {
  const { paramMin, paramMax } = s.facets;
  return {
    search: s.search || options.defaultSearch || undefined,
    sort: s.sort,
    ascending: s.ascending,
    tags: hubTags(s, options.fixedTags ?? []),
    numParams:
      paramMin != null || paramMax != null
        ? { min: paramMin ?? undefined, max: paramMax ?? undefined }
        : undefined,
    limit: PAGE_SIZE,
    cursor,
    siblings: options.withSiblings,
  };
}

/** How many facet filters are set, for the Filters button. */
export function activeFacetCount(f: HubFacetFilters): number {
  return (
    [f.task, f.library, f.license, f.baseRepo.trim() || null].filter((v) => v != null).length +
    f.quantBits.length +
    [f.paramMin, f.paramMax].filter((v) => v != null).length +
    (f.baseOnly ? 1 : 0)
  );
}

/** Hub tags: the fixed ones, then the facet filters. `baseOnly` is not a tag. */
function hubTags(s: QueryFields, fixedTags: string[]): string[] {
  const f = s.facets;
  const tags: string[] = [...fixedTags];
  if (f.task) tags.push(f.task);
  if (f.library) tags.push(f.library);
  if (f.license) tags.push(`license:${f.license}`);
  for (const bits of f.quantBits) tags.push(`${bits}-bit`);
  const repo = f.baseRepo.trim();
  // The Hub only filters the tree with a relation and a repo together.
  if (repo) tags.push(`base_model:${f.baseRelation}:${repo}`);
  if (s.ggufOnly) tags.push("gguf");
  return tags;
}

/** Stable cache key for a first-page query. */
function cacheKey(s: QueryFields, options: HubBrowseOptions): string {
  const q = queryFor(s, options);
  return JSON.stringify([
    q.search ?? "",
    q.sort,
    q.ascending,
    [...(q.tags ?? [])].sort(),
    q.numParams ?? null,
  ]);
}

interface CacheEntry {
  models: HubModel[];
  nextCursor: string | null;
  at: number;
}

/**
 * A browse state with its own result cache, debounce timer and request sequence. A page that browses
 * the Hub creates one; the instances do not share a cache, a timer or a stale-response check.
 */
export function createHubBrowseStore(options: HubBrowseOptions = {}): HubBrowseStore {
  /** Result cache for first-page queries, keyed by cacheKey(). */
  const resultCache = new Map<string, CacheEntry>();
  /** Debounce timer of this instance. */
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  /** Serial number to discard stale responses after a newer refresh starts. */
  let refreshSeq = 0;

  const fetchPage = async (
    s: QueryFields,
    cursor?: string,
  ): Promise<{ models: HubModel[]; nextCursor: string | null }> =>
    listHubModels(queryFor(s, options, cursor));

  return create<HubBrowseState>((set, get) => {
    /** Run the refresh that a change made during a load was waiting for. */
    const runQueuedRefresh = () => {
      if (!get().refreshQueued) return;
      set({ refreshQueued: false });
      void get().refresh();
    };

    /** Reset the list and refetch the first page. */
    const changed = (partial: Partial<HubBrowseState>) => {
      set({ ...partial, models: [], nextCursor: null, error: null, loadMoreError: null });
      void get().refresh();
    };

    return {
      search: "",
      sort: "downloads",
      ascending: false,
      facets: DEFAULT_FACETS,
      ggufOnly: true,
      models: [],
      nextCursor: null,
      isLoading: false,
      isFetchingMore: false,
      refreshQueued: false,
      error: null,
      loadMoreError: null,

      setSearch: (search) => set({ search }),
      setSort: (sort) => changed({ sort }),
      toggleAscending: () => changed({ ascending: !get().ascending }),
      setFacet: (key, value) => {
        const facets = { ...get().facets, [key]: value };
        if (key === "baseOnly") {
          // Client-side only: the loaded page is filtered in the browser, nothing is refetched.
          set({ facets });
          return;
        }
        changed({ facets });
      },
      clearFacets: () => changed({ facets: DEFAULT_FACETS }),
      setGgufOnly: (v) => changed({ ggufOnly: v }),
      refresh: () => {
        // Debounce: collapse rapid toggles into a single request.
        if (refreshTimer) clearTimeout(refreshTimer);
        return new Promise<void>((resolve) => {
          refreshTimer = setTimeout(() => {
            void (async () => {
              const s = get();
              const key = cacheKey(s, options);

              // A refresh is already in flight: run this one when it ends, with the latest filters.
              if (s.isLoading) {
                set({ refreshQueued: true });
                resolve();
                return;
              }

              // Serve from cache when fresh.
              const cached = resultCache.get(key);
              if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
                set({
                  models: cached.models,
                  nextCursor: cached.nextCursor,
                  isLoading: false,
                  error: null,
                });
                resolve();
                return;
              }

              const seq = ++refreshSeq;
              set({ isLoading: true, error: null, loadMoreError: null });
              try {
                const page = await fetchPage(s);
                if (seq !== refreshSeq) {
                  resolve(); // a newer refresh superseded this one
                  return;
                }
                resultCache.set(key, {
                  models: page.models,
                  nextCursor: page.nextCursor,
                  at: Date.now(),
                });
                set({ models: page.models, nextCursor: page.nextCursor, isLoading: false });
              } catch (err) {
                if (seq === refreshSeq) set({ error: String(err), isLoading: false });
              }
              runQueuedRefresh();
              resolve();
            })();
          }, REFRESH_DEBOUNCE_MS);
        });
      },
      fetchMore: async () => {
        const s = get();
        if (!s.nextCursor || s.isFetchingMore) return;
        set({ isFetchingMore: true, loadMoreError: null });
        try {
          const page = await fetchPage(s, s.nextCursor);
          set({
            models: [...s.models, ...page.models],
            nextCursor: page.nextCursor,
            isFetchingMore: false,
          });
        } catch (err) {
          set({ loadMoreError: String(err), isFetchingMore: false });
        }
      },
    };
  });
}

/** The Hugging Face tab's browse state. */
export const useHubBrowseStore = createHubBrowseStore();
