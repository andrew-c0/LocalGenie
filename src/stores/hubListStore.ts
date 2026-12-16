import { create, type StoreApi, type UseBoundStore } from "zustand";
import { errorMessage } from "../utils/errorMessage";

/** One hub list: its items, or null until the first read has finished, and the state of the last read. */
export interface HubListState<T> {
  items: T[] | null;
  /** A read is running. */
  isLoading: boolean;
  /** The text of the last failed read, or null. Kept apart from the items so a failed refresh keeps them on screen. */
  error: string | null;
  /** Reads the list. `refresh` asks the service again rather than its copy. Ignored while a read runs. */
  load: (refresh: boolean) => Promise<void>;
  /** Reads the list when no read has succeeded yet and none is running. A list already read is kept. */
  loadIfNeeded: () => void;
}

/**
 * A store for one hub list that is read once and kept across page visits. The search, the sort and the paging happen
 * in the browser. `loadError` is the message shown when a read fails without a text of its own.
 */
export function createHubListStore<T>(
  read: (refresh: boolean) => Promise<T[]>,
  loadError: string,
): UseBoundStore<StoreApi<HubListState<T>>> {
  return create<HubListState<T>>((set, get) => ({
    items: null,
    isLoading: false,
    error: null,

    load: async (refresh) => {
      if (get().isLoading) return;
      set({ isLoading: true, error: null });
      try {
        const items = await read(refresh);
        set({ items, isLoading: false });
      } catch (err) {
        set({ error: errorMessage(err, loadError), isLoading: false });
      }
    },

    loadIfNeeded: () => {
      const state = get();
      if (state.items === null && !state.isLoading) void state.load(false);
    },
  }));
}
