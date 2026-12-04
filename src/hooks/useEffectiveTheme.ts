import { useEffect, useLayoutEffect } from "react";
import { watchSystemDark } from "../services/theme";
import { useThemeStore } from "../stores/themeStore";
import { type EffectiveTheme, effectiveTheme } from "../utils/themePrefs";

/**
 * The light or dark theme in use. It follows Windows live while the mode is "system", and it is written to the
 * document: `color-scheme` (scrollbars, native inputs) and `data-theme` for the few rules that need it. The
 * document update runs before the browser paints, so a theme change does not flash.
 */
export function useEffectiveTheme(): EffectiveTheme {
  const theme = useThemeStore((s) => effectiveTheme(s.mode, s.systemPrefersDark));

  useEffect(() => {
    return watchSystemDark((dark) => useThemeStore.getState().setSystemPrefersDark(dark));
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.colorScheme = theme;
    root.dataset.theme = theme;
  }, [theme]);

  return theme;
}
