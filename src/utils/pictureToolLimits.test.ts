import { describe, expect, it } from "vitest";
import { IMAGE_MAX_AREA, IMAGE_MAX_SIDE } from "./imageSizeBounds";
import { LARGEST_PICTURE_SIDES, parseMaxPixels, parseSteps } from "./pictureToolLimits";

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
    for (const side of [512, 768, 1024]) {
      expect(parseMaxPixels(side * side)).toBe(side * side);
    }
  });

  it("offers no size above the picture limit, and its largest side is the limit's side", () => {
    expect(LARGEST_PICTURE_SIDES).toEqual([512, 768, 1024]);
    expect(Math.max(...LARGEST_PICTURE_SIDES)).toBe(IMAGE_MAX_SIDE);
  });

  it("reads a saved pixel count above the picture limit (an old 1536 or 2048 square) as the limit", () => {
    expect(parseMaxPixels(1536 * 1536)).toBe(IMAGE_MAX_AREA);
    expect(parseMaxPixels(2048 * 2048)).toBe(IMAGE_MAX_AREA);
  });

  it("reads any other value, a side instead of a pixel count, or a text, as null", () => {
    for (const raw of [1000 * 1000, 2048, 0, -1, "1048576", null, undefined, Number.NaN]) {
      expect(parseMaxPixels(raw)).toBeNull();
    }
  });
});
