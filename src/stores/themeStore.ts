import { create } from "zustand";
import {
  loadSavedThemeMode,
  readThemeMirror,
  saveThemeMode,
  systemPrefersDark,
  writeThemeMirror,
} from "../services/theme";
import type { ThemeMode } from "../utils/themePrefs";

interface ThemeState {
  /** The chosen mode. Read from the mirror at first render, then replaced by the saved preference once it loads. */
  mode: ThemeMode;
  /** Whether Windows uses the dark app theme. Only matters in "system" mode. */
  systemPrefersDark: boolean;
  /** Reads the saved mode at startup. Keeps the mirrored mode when nothing was saved or the read fails. */
  loadMode: () => Promise<void>;
  /** Applies a mode at once and saves it for the next run. */
  setMode: (mode: ThemeMode) => void;
  setSystemPrefersDark: (dark: boolean) => void;
}

/** The app theme choice. Components read the effective light or dark theme with `useEffectiveTheme`. */
/** Set once the user picks a mode, so a slow startup read cannot overwrite that choice. */
let chosenThisRun = false;

export const useThemeStore = create<ThemeState>((set) => ({
  mode: readThemeMirror(),
  systemPrefersDark: systemPrefersDark(),
  loadMode: async () => {
    try {
      const saved = await loadSavedThemeMode();
      if (saved === null || chosenThisRun) return;
      set({ mode: saved });
      writeThemeMirror(saved);
    } catch (err) {
      console.warn("[theme] Saved theme unavailable:", err);
    }
  },
  setMode: (mode) => {
    chosenThisRun = true;
    set({ mode });
    writeThemeMirror(mode);
    saveThemeMode(mode).catch((err: unknown) => console.warn("[theme] Could not save theme:", err));
  },
  setSystemPrefersDark: (dark) => set({ systemPrefersDark: dark }),
}));
