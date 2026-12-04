import { describe, expect, it } from "vitest";
import { effectiveTheme, resolveThemeMode } from "./themePrefs";

describe("resolveThemeMode", () => {
  it("keeps each known mode", () => {
    expect(resolveThemeMode("system")).toBe("system");
    expect(resolveThemeMode("light")).toBe("light");
    expect(resolveThemeMode("dark")).toBe("dark");
  });

  it("falls back to system for anything unknown", () => {
    expect(resolveThemeMode(null)).toBe("system");
    expect(resolveThemeMode(undefined)).toBe("system");
    expect(resolveThemeMode(3)).toBe("system");
    expect(resolveThemeMode(true)).toBe("system");
    expect(resolveThemeMode("Dark")).toBe("system");
    expect(resolveThemeMode("")).toBe("system");
  });
});

describe("effectiveTheme", () => {
  it("follows Windows in system mode", () => {
    expect(effectiveTheme("system", true)).toBe("dark");
    expect(effectiveTheme("system", false)).toBe("light");
  });

  it("ignores Windows when a theme is picked", () => {
    expect(effectiveTheme("light", true)).toBe("light");
    expect(effectiveTheme("light", false)).toBe("light");
    expect(effectiveTheme("dark", true)).toBe("dark");
    expect(effectiveTheme("dark", false)).toBe("dark");
  });
});
