import { describe, expect, it } from "vitest";
import { IMAGE_MAX_AREA } from "./imageSizeBounds";
import {
  areaOf,
  capPictureSize,
  isOverLimit,
  pictureLimitOf,
  withinPictureLimit,
} from "./imageSizeLimit";

const USUAL = { width: 1024, height: 1024 };

describe("pictureLimitOf", () => {
  it("is the model's usual size when Settings gives none", () => {
    expect(pictureLimitOf(USUAL, null)).toEqual({ area: 1024 * 1024, size: USUAL });
  });

  it("is the picture limit, not the usual size, when the usual size is above it", () => {
    expect(pictureLimitOf({ width: 2048, height: 2048 }, null)).toEqual({
      area: IMAGE_MAX_AREA,
      size: { width: 1024, height: 1024 },
    });
  });

  it("never gives a Settings pixel count above the picture limit", () => {
    expect(pictureLimitOf(USUAL, 1536 * 1536).area).toBe(IMAGE_MAX_AREA);
    expect(pictureLimitOf(USUAL, 2048 * 2048).size).toEqual({ width: 1024, height: 1024 });
  });

  it("is a square of the chosen side when Settings gives a pixel count", () => {
    expect(pictureLimitOf(USUAL, 512 * 512)).toEqual({
      area: 512 * 512,
      size: { width: 512, height: 512 },
    });
  });

  it("keeps the usual size as the limit's size when the pixel count is the usual one", () => {
    const wide = { width: 1024, height: 512 };
    expect(pictureLimitOf(wide, 1024 * 512).size).toEqual(wide);
  });
});

describe("capPictureSize", () => {
  const limit = pictureLimitOf(USUAL, null);

  it("takes a 2048 x 2048 request down to the usual 1024 x 1024", () => {
    expect(capPictureSize({ width: 2048, height: 2048 }, limit)).toEqual({
      width: 1024,
      height: 1024,
    });
  });

  it("keeps a wide request's shape: 2048 x 1024 becomes 1448 x 720, within the limit", () => {
    const capped = capPictureSize({ width: 2048, height: 1024 }, limit);
    expect(capped).toEqual({ width: 1448, height: 720 });
    expect(areaOf(capped)).toBeLessThanOrEqual(limit.area);
  });

  it("keeps a tall request's shape too", () => {
    const capped = capPictureSize({ width: 1024, height: 2048 }, limit);
    expect(capped).toEqual({ width: 720, height: 1448 });
  });

  it("leaves a size at or under the limit unchanged", () => {
    expect(capPictureSize({ width: 768, height: 1024 }, limit)).toEqual({
      width: 768,
      height: 1024,
    });
    expect(capPictureSize(USUAL, limit)).toEqual(USUAL);
  });

  it("keeps every side a multiple of 8 and the area within the limit, for many shapes", () => {
    for (const width of [64, 200, 640, 1000, 1536, 2048]) {
      for (const height of [64, 304, 776, 1024, 2048]) {
        const capped = capPictureSize({ width, height }, limit);
        expect(capped.width % 8).toBe(0);
        expect(capped.height % 8).toBe(0);
        expect(areaOf(capped)).toBeLessThanOrEqual(limit.area);
        expect(capped.width).toBeGreaterThanOrEqual(64);
        expect(capped.height).toBeGreaterThanOrEqual(64);
      }
    }
  });

  it("uses the step given, for an edit's multiples of 16", () => {
    const capped = capPictureSize(
      { width: 720, height: 368 },
      pictureLimitOf(USUAL, 256 * 256),
      16,
    );
    expect(capped).toEqual({ width: 352, height: 176 });
    expect(capped.width % 16).toBe(0);
    expect(capped.height % 16).toBe(0);
  });

  it("never takes a side below the minimum of 64", () => {
    const capped = capPictureSize({ width: 2048, height: 64 }, pictureLimitOf(USUAL, 512 * 512));
    expect(capped.height).toBeGreaterThanOrEqual(64);
  });
});

describe("isOverLimit", () => {
  it("is true only above the limit's pixel count", () => {
    const limit = pictureLimitOf(USUAL, null);
    expect(isOverLimit({ width: 1024, height: 1024 }, limit)).toBe(false);
    expect(isOverLimit({ width: 1032, height: 1024 }, limit)).toBe(true);
  });
});

describe("withinPictureLimit", () => {
  it("keeps a picture at or under 1024 x 1024 in area, whatever its shape", () => {
    expect(withinPictureLimit({ width: 1536, height: 640 })).toEqual({ width: 1536, height: 640 });
    expect(withinPictureLimit({ width: 1024, height: 1024 })).toEqual({
      width: 1024,
      height: 1024,
    });
  });

  it("reduces a 2048 x 2048 size to 1024 x 1024", () => {
    expect(withinPictureLimit({ width: 2048, height: 2048 })).toEqual({
      width: 1024,
      height: 1024,
    });
  });

  it("reduces 1536 x 1024 with its shape, rounding down so it never goes back over the limit", () => {
    const capped = withinPictureLimit({ width: 1536, height: 1024 });
    expect(capped).toEqual({ width: 1248, height: 832 });
    expect(areaOf(capped)).toBeLessThanOrEqual(IMAGE_MAX_AREA);
  });

  it("keeps the area inside the limit for many sizes, and steps a reduced size in the step given", () => {
    for (const step of [8, 16]) {
      for (const width of [64, 200, 640, 1000, 1536, 2048]) {
        for (const height of [64, 304, 776, 1024, 2048]) {
          const capped = withinPictureLimit({ width, height }, step);
          expect(areaOf(capped)).toBeLessThanOrEqual(IMAGE_MAX_AREA);
          expect(capped.width).toBeLessThanOrEqual(2048);
          if (areaOf({ width, height }) > IMAGE_MAX_AREA) {
            expect(capped.width % step).toBe(0);
            expect(capped.height % step).toBe(0);
          }
        }
      }
    }
  });
});
