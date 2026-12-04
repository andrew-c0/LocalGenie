import { FluentProvider, webDarkTheme, webLightTheme } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { useEffectiveTheme } from "../../../hooks/useEffectiveTheme";

/** The Fluent theme for each effective light or dark theme. */
const FLUENT_THEMES = { light: webLightTheme, dark: webDarkTheme };

/** Fluent provider that uses the light or dark theme chosen in Settings (or Windows' setting in "system" mode). */
export default function ThemedProvider({ children }: { children: ReactNode }) {
  const theme = useEffectiveTheme();
  return <FluentProvider theme={FLUENT_THEMES[theme]}>{children}</FluentProvider>;
}
