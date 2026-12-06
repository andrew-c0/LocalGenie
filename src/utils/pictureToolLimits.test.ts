import { describe, expect, it } from "vitest";
import { parseMaxPixels, parseSteps } from "./pictureToolLimits";

describe("parseSteps", () => {
  it("reads a whole step count from 1 to 50", () => {
    expect(parseSteps(1)).toBe(1);
    expect(parseSteps(8)).toBe(8);
    expect(parseSteps(50)).toBe(50);
  });

  it("reads anything else as the model's default, null", () => {
    for (const raw of [0, 51, 8.5, -3, Number.NaN, "8", true, null, undefined, { steps: 8 }]) {
      expect(parseSteps(raw)).toBeNull();
    }
  });
});

describe("parseMaxPixels", () => {
  it("reads each largest picture Settings offers, as its pixel count", () => {
    for (const side of [512, 768, 1024, 1536, 2048]) {
      expect(parseMaxPixels(side * side)).toBe(side * side);
    }
  });

  it("reads any other value, a side instead of a pixel count, or a text, as null", () => {
    for (const raw of [1000 * 1000, 2048, 0, -1, "1048576", null, undefined, Number.NaN]) {
      expect(parseMaxPixels(raw)).toBeNull();
    }
  });
});
