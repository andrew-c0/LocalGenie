import {
  DARK_SCHEME_QUERY,
  resolveThemeMode,
  THEME_MIRROR_KEY,
  THEME_MODE_DEFAULT,
  THEME_MODE_KEY,
  type ThemeMode,
} from "../utils/themePrefs";
import * as db from "./database";

/** The mode saved in the preference table, or null when no mode was ever saved. */
export async function loadSavedThemeMode(): Promise<ThemeMode | null> {
  const stored = await db.getPreference<unknown>(THEME_MODE_KEY);
  return stored === null ? null : resolveThemeMode(stored);
}

/** Saves the theme mode to the preference table. */
export async function saveThemeMode(mode: ThemeMode): Promise<void> {
  await db.setPreference(THEME_MODE_KEY, mode, "string");
}

/** The mirrored mode, read synchronously so the first render already uses the right theme. */
export function readThemeMirror(): ThemeMode {
  try {
    return resolveThemeMode(window.localStorage.getItem(THEME_MIRROR_KEY));
  } catch {
    return THEME_MODE_DEFAULT;
  }
}

/** Mirrors the mode to localStorage. A blocked or full storage only loses the mirror; the saved preference still holds. */
export function writeThemeMirror(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_MIRROR_KEY, mode);
  } catch {
    // Nothing else to do: the first render falls back to the system theme.
  }
}

/** Whether Windows currently uses the dark app theme. */
export function systemPrefersDark(): boolean {
  return window.matchMedia(DARK_SCHEME_QUERY).matches;
}

/** Calls `onChange` each time Windows switches between light and dark. Returns the function that stops the listening. */
export function watchSystemDark(onChange: (dark: boolean) => void): () => void {
  const query = window.matchMedia(DARK_SCHEME_QUERY);
  const handleChange = (event: MediaQueryListEvent) => onChange(event.matches);
  query.addEventListener("change", handleChange);
  return () => query.removeEventListener("change", handleChange);
}
