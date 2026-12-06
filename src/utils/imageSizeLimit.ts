import type { ImageSize } from "../types";
import { IMAGE_SIZE_MAX, IMAGE_SIZE_MIN, IMAGE_SIZE_STEP } from "./playground";

/**
 * The largest picture a picture tool draws, as a pixel count. The default is the model's usual size; Settings > Tools
 * may set a square size instead. A picture over the limit is drawn smaller, with its shape kept.
 */
export interface PictureLimit {
  area: number;
  /** The limit as a size for the texts: the model's usual size, or a square of the chosen side. */
  size: ImageSize;
}

/** A size that was reduced to the limit: the size asked for, and the limit it was above. */
export interface SizeReduction {
  requested: ImageSize;
  limit: ImageSize;
}

/** The pixel count of a size. */
export function areaOf(size: ImageSize): number {
  return size.width * size.height;
}

/**
 * The limit for a model: its usual size when Settings gives none, else the pixel count Settings gives (a square
 * size's pixels, so its side is exact).
 */
export function pictureLimitOf(usual: ImageSize, maxPixels: number | null): PictureLimit {
  const usualSize = { width: usual.width, height: usual.height };
  if (maxPixels === null || maxPixels === areaOf(usual)) {
    return { area: areaOf(usual), size: usualSize };
  }
  const side = Math.round(Math.sqrt(maxPixels));
  return { area: maxPixels, size: { width: side, height: side } };
}

/** True when a size has more pixels than the limit allows. */
export function isOverLimit(size: ImageSize, limit: PictureLimit): boolean {
  return areaOf(size) > limit.area;
}

/**
 * A size kept under the limit. A size at or under it is unchanged. Over it, both sides scale down by the same factor
 * (so the shape is kept), then each side rounds down to a multiple of `step`, and stays within the size limits. The
 * pixel count of the result is never above the limit.
 */
export function capPictureSize(
  size: ImageSize,
  limit: PictureLimit,
  step: number = IMAGE_SIZE_STEP,
): ImageSize {
  if (!isOverLimit(size, limit)) return size;
  const scale = Math.sqrt(limit.area / areaOf(size));
  return {
    width: floorToStep(size.width * scale, step),
    height: floorToStep(size.height * scale, step),
  };
}

/** A value rounded down to a multiple of `step`, kept inside the size limits. */
function floorToStep(value: number, step: number): number {
  const floored = Math.floor(value / step) * step;
  return Math.min(IMAGE_SIZE_MAX, Math.max(IMAGE_SIZE_MIN, floored));
}
