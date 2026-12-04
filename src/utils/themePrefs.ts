/** Preference key: the theme mode, kept in the preference table. */
export const THEME_MODE_KEY = "theme_mode";

/** localStorage key mirroring the theme mode, read before the first render so the theme never flashes. */
// public/theme-boot.js reads this key by name before the app loads; keep the two in step.
export const THEME_MIRROR_KEY = "localgenie.theme";

/** The media query that is true while Windows uses the dark app theme. */
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** "system" follows the Windows setting; "light" and "dark" override it. */
export type ThemeMode = "system" | "light" | "dark";

/** The theme that is actually drawn. */
export type EffectiveTheme = "light" | "dark";

export const THEME_MODE_DEFAULT: ThemeMode = "system";

const THEME_MODES: readonly ThemeMode[] = ["system", "light", "dark"];

/** The mode from a stored value. Anything that is not a known mode (missing, a number, an old value) counts as the default. */
export function resolveThemeMode(stored: unknown): ThemeMode {
  return THEME_MODES.find((mode) => mode === stored) ?? THEME_MODE_DEFAULT;
}

/** The theme drawn for a mode. "system" takes the Windows setting; the other modes ignore it. */
export function effectiveTheme(mode: ThemeMode, systemPrefersDark: boolean): EffectiveTheme {
  if (mode === "system") return systemPrefersDark ? "dark" : "light";
  return mode;
}
