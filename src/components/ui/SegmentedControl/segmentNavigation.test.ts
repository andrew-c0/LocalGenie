import { describe, expect, it } from "vitest";
import { nextSegmentIndex, tabStopIndex } from "./segmentNavigation";

const ALL_ENABLED = [true, true, true];

describe("nextSegmentIndex", () => {
  it("moves to the next button on Right and Down", () => {
    expect(nextSegmentIndex(0, "ArrowRight", ALL_ENABLED)).toBe(1);
    expect(nextSegmentIndex(1, "ArrowDown", ALL_ENABLED)).toBe(2);
  });

  it("moves back on Left and Up", () => {
    expect(nextSegmentIndex(2, "ArrowLeft", ALL_ENABLED)).toBe(1);
    expect(nextSegmentIndex(1, "ArrowUp", ALL_ENABLED)).toBe(0);
  });

  it("wraps at both ends", () => {
    expect(nextSegmentIndex(2, "ArrowRight", ALL_ENABLED)).toBe(0);
    expect(nextSegmentIndex(0, "ArrowLeft", ALL_ENABLED)).toBe(2);
  });

  it("skips disabled buttons in both directions", () => {
    const middleDisabled = [true, false, true];
    expect(nextSegmentIndex(0, "ArrowRight", middleDisabled)).toBe(2);
    expect(nextSegmentIndex(2, "ArrowLeft", middleDisabled)).toBe(0);
  });

  it("goes to the first and last enabled button on Home and End", () => {
    expect(nextSegmentIndex(1, "Home", ALL_ENABLED)).toBe(0);
    expect(nextSegmentIndex(0, "End", ALL_ENABLED)).toBe(2);
    expect(nextSegmentIndex(1, "Home", [false, true, true])).toBe(1);
    expect(nextSegmentIndex(1, "End", [true, true, false])).toBe(1);
  });

  it("returns null for keys that do not move the focus", () => {
    expect(nextSegmentIndex(1, "Enter", ALL_ENABLED)).toBeNull();
    expect(nextSegmentIndex(1, " ", ALL_ENABLED)).toBeNull();
    expect(nextSegmentIndex(1, "Tab", ALL_ENABLED)).toBeNull();
  });

  it("returns null when there are no buttons, or none is enabled", () => {
    expect(nextSegmentIndex(0, "ArrowRight", [])).toBeNull();
    expect(nextSegmentIndex(0, "ArrowRight", [false, false])).toBeNull();
    expect(nextSegmentIndex(0, "Home", [false, false])).toBeNull();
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
