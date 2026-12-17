import { describe, expect, it } from "vitest";
import { clampPercent } from "./percent";

describe("clampPercent", () => {
  it("keeps values inside 0 to 100", () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(120)).toBe(100);
    expect(clampPercent(37.5)).toBe(37.5);
  });

  it("keeps the edges", () => {
    expect(clampPercent(0)).toBe(0);
    expect(clampPercent(100)).toBe(100);
  });

  it("counts a value that is not a number as 0", () => {
    expect(clampPercent(Number.NaN)).toBe(0);
  });
});
