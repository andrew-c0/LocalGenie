import { create } from "zustand";
import { listSpeechHubReleases } from "../services/playground";
import type { SpeechHubKind, SpeechHubRelease } from "../types";
import { errorMessage } from "../utils/errorMessage";

/** The read failure shown when a release list cannot be read. */
const RELEASES_LOAD_ERROR = "Could not read the speech models from GitHub.";

/** One sherpa-onnx release list: its assets, and the state of its last read. */
export interface SpeechHubList {
  /** Every release asset of the list, or null until the first read has finished. */
  releases: SpeechHubRelease[] | null;
  isLoading: boolean;
  /** The text of the last failed read, or null. Kept apart from the list so a failed refresh keeps the rows. */
  error: string | null;
}

const EMPTY_LIST: SpeechHubList = { releases: null, isLoading: false, error: null };

/**
 * The sherpa-onnx speech lists of the Playground's Hugging Face view: one per kind (speech to text, text to speech,
 * clean up or split). Each is read once and kept across page visits; the search, the sort and the paging happen in
 * the browser. A failed refresh keeps the list on screen, and its error is shown beside it.
 */
interface SpeechHubState {
  lists: Record<SpeechHubKind, SpeechHubList>;
  /** Reads a kind's list. `refresh` asks GitHub again rather than the backend's copy. Ignored while that list reads. */
  load: (kind: SpeechHubKind, refresh: boolean) => Promise<void>;
  /** Reads a kind's list when no read has succeeded yet and none is running. A list already read is kept. */
  loadIfNeeded: (kind: SpeechHubKind) => void;
}

export const useSpeechHubStore = create<SpeechHubState>((set, get) => {
  /** Changes one kind's list, keeping its rows and the other kinds. */
  const patchList = (kind: SpeechHubKind, patch: Partial<SpeechHubList>) =>
    set((state) => ({ lists: { ...state.lists, [kind]: { ...state.lists[kind], ...patch } } }));

  return {
    lists: { stt: EMPTY_LIST, tts: EMPTY_LIST, audio: EMPTY_LIST },

    load: async (kind, refresh) => {
      if (get().lists[kind].isLoading) return;
      patchList(kind, { isLoading: true, error: null });
      try {
        const releases = await listSpeechHubReleases(kind, refresh);
        patchList(kind, { releases, isLoading: false });
      } catch (err) {
        patchList(kind, { error: errorMessage(err, RELEASES_LOAD_ERROR), isLoading: false });
      }
    },

    loadIfNeeded: (kind) => {
      const list = get().lists[kind];
      if (list.releases === null && !list.isLoading) void get().load(kind, false);
    },
  };
});
