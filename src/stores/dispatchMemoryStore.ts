import { create } from "zustand";
import {
  deleteDispatchMemory,
  listDispatchMemory,
  loadDispatchMemoryEnabled,
  saveDispatchMemory,
  saveDispatchMemoryEnabled,
  suggestDispatchMemory,
} from "../services/dispatchMemory";
import type { DispatchMemory, DispatchMemoryInput } from "../types";

interface DispatchMemoryState {
  /** Every entry and suggestion, oldest first. Empty until loaded. */
  memories: DispatchMemory[];
  /** True once the list has been read. */
  loaded: boolean;
  /** The load failure, kept as the raw error. Null when the last load worked or has not failed. */
  loadError: unknown;
  /** The "Use memory in Dispatch" switch. On by default. Off: no conversation uses memory, old ones included. */
  enabled: boolean;
  /** Reads the list and the switch. Safe to call again to retry. */
  load: () => Promise<void>;
  /** Adds an entry or edits one, and puts it into the list. Saving a suggestion accepts it. Rejects with the reason. */
  save: (input: DispatchMemoryInput) => Promise<DispatchMemory>;
  /** Removes an entry, or rejects a suggestion. Rejects when it cannot be removed. */
  remove: (id: string) => Promise<void>;
  /**
   * Stores a suggestion a conversation made and puts the entry the backend returns into the list (the same entry when
   * the fact was suggested before). Rejects with the backend's reason.
   */
  suggest: (content: string, sourceTaskId: string) => Promise<DispatchMemory>;
  /** Turns the switch on or off and saves it. Rejects when the save fails. */
  setEnabled: (enabled: boolean) => Promise<void>;
}

/** Orders entries oldest first, as the backend lists them. */
function byCreation(a: DispatchMemory, b: DispatchMemory): number {
  return a.createdAt - b.createdAt;
}

/** The list with `entry` in place of the one with its id, or added when it is new. Oldest first. */
export function withMemory(
  entries: readonly DispatchMemory[],
  entry: DispatchMemory,
): DispatchMemory[] {
  const exists = entries.some((item) => item.id === entry.id);
  const next = exists
    ? entries.map((item) => (item.id === entry.id ? entry : item))
    : [...entries, entry];
  return [...next].sort(byCreation);
}

/** The list without the entry with this id. */
export function withoutMemory(entries: readonly DispatchMemory[], id: string): DispatchMemory[] {
  return entries.filter((item) => item.id !== id);
}

/**
 * The Dispatch memory Settings edits and conversations read. A conversation takes a snapshot of the active entries when
 * it is created (see `services/dispatchCreate.ts`), so editing an entry later does not change a conversation.
 */
export const useDispatchMemoryStore = create<DispatchMemoryState>((set, get) => ({
  memories: [],
  loaded: false,
  loadError: null,
  enabled: true,

  load: async () => {
    try {
      const [memories, saved] = await Promise.all([
        listDispatchMemory(),
        loadDispatchMemoryEnabled().catch(() => null),
      ]);
      set({
        memories: [...memories].sort(byCreation),
        loaded: true,
        loadError: null,
        enabled: saved ?? true,
      });
    } catch (err) {
      console.warn("[dispatch] Could not load the memory:", err);
      set({ loadError: err });
    }
  },

  save: async (input) => {
    const saved = await saveDispatchMemory(input);
    set({ memories: withMemory(get().memories, saved) });
    return saved;
  },

  remove: async (id) => {
    await deleteDispatchMemory(id);
    set({ memories: withoutMemory(get().memories, id) });
  },

  suggest: async (content, sourceTaskId) => {
    const suggested = await suggestDispatchMemory(content, sourceTaskId);
    set({ memories: withMemory(get().memories, suggested) });
    return suggested;
  },

  setEnabled: async (enabled) => {
    await saveDispatchMemoryEnabled(enabled);
    set({ enabled });
  },
}));
