import { describe, expect, it } from "vitest";
import { nextSegmentIndex, tabStopIndex } from "./segmentNavigation";

describe("nextSegmentIndex", () => {
  it("moves to the next button on Right and Down", () => {
    expect(nextSegmentIndex(0, "ArrowRight", 3)).toBe(1);
    expect(nextSegmentIndex(1, "ArrowDown", 3)).toBe(2);
  });

  it("moves back on Left and Up", () => {
    expect(nextSegmentIndex(2, "ArrowLeft", 3)).toBe(1);
    expect(nextSegmentIndex(1, "ArrowUp", 3)).toBe(0);
  });

  it("wraps at both ends", () => {
    expect(nextSegmentIndex(2, "ArrowRight", 3)).toBe(0);
    expect(nextSegmentIndex(0, "ArrowLeft", 3)).toBe(2);
  });

  it("goes to the first and last button on Home and End", () => {
    expect(nextSegmentIndex(1, "Home", 3)).toBe(0);
    expect(nextSegmentIndex(0, "End", 3)).toBe(2);
  });

  it("returns null for keys that do not move the focus", () => {
    expect(nextSegmentIndex(1, "Enter", 3)).toBeNull();
    expect(nextSegmentIndex(1, " ", 3)).toBeNull();
    expect(nextSegmentIndex(1, "Tab", 3)).toBeNull();
  });

  it("returns null when there are no buttons", () => {
    expect(nextSegmentIndex(0, "ArrowRight", 0)).toBeNull();
  });
});

describe("tabStopIndex", () => {
  it("is the index of the selected value", () => {
    expect(tabStopIndex(["off", "ask", "on"], "ask")).toBe(1);
  });

  it("falls back to the first button when the value is not an option", () => {
    expect(tabStopIndex(["off", "on"], "ask")).toBe(0);
  });
});
