import { describe, expect, it } from "vitest";
import {
  capResultText,
  DEFAULT_RESULT_CHARS,
  RESULT_MAX_CHARS,
  RESULT_MIN_CHARS,
  resultBudgetChars,
} from "./resultBudget";

describe("capResultText", () => {
  it("leaves a text within the budget alone", () => {
    expect(capResultText("short", 10)).toEqual({ content: "short", truncated: false });
    expect(capResultText("exact", 5)).toEqual({ content: "exact", truncated: false });
  });

  it("cuts a longer text and ends it with the note the backend uses", () => {
    expect(capResultText("abcdefghij", 4)).toEqual({
      content: "abcd\n[truncated: showing 4 of 10 characters]",
      truncated: true,
    });
  });

  it("counts characters, not UTF-16 units, so an emoji is one character", () => {
    expect(capResultText("a😀b😀c", 3)).toEqual({
      content: "a😀b\n[truncated: showing 3 of 5 characters]",
      truncated: true,
    });
  });

  it("uses the backend's default budget for a run that sets none", () => {
    expect(DEFAULT_RESULT_CHARS).toBe(8000);
  });
});

describe("resultBudgetChars", () => {
  it("is 15% of the window at 3.5 characters per token", () => {
    // 4096 * 0.15 * 3.5 = 2150.4, rounded to 2150.
    expect(resultBudgetChars(4096)).toBe(2150);
    // 8192 * 0.15 * 3.5 = 4300.8, rounded to 4301.
    expect(resultBudgetChars(8192)).toBe(4301);
  });

  it("gives a 32k window a larger budget than a 4k one", () => {
    expect(resultBudgetChars(32768)).toBe(17203);
    expect(resultBudgetChars(32768)).toBeGreaterThan(resultBudgetChars(4096) ?? 0);
  });

  it("never goes below the minimum, so a tiny window still reads a page", () => {
    expect(resultBudgetChars(512)).toBe(RESULT_MIN_CHARS);
    expect(resultBudgetChars(1)).toBe(RESULT_MIN_CHARS);
  });

  it("never goes above the maximum", () => {
    expect(resultBudgetChars(1_000_000)).toBe(RESULT_MAX_CHARS);
  });

  it("is undefined when the window is not known, so the backend default applies", () => {
    expect(resultBudgetChars(null)).toBeUndefined();
    expect(resultBudgetChars(undefined)).toBeUndefined();
  });

  it("is undefined for a window that cannot be a size", () => {
    expect(resultBudgetChars(0)).toBeUndefined();
    expect(resultBudgetChars(-4096)).toBeUndefined();
    expect(resultBudgetChars(Number.NaN)).toBeUndefined();
    expect(resultBudgetChars(Number.POSITIVE_INFINITY)).toBeUndefined();
  });
});
