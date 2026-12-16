import type { ImageSize } from "../types";
import {
  IMAGE_MAX_AREA,
  IMAGE_MAX_SIDE,
  IMAGE_SIZE_MAX,
  IMAGE_SIZE_MIN,
  IMAGE_SIZE_STEP,
} from "./imageSizeBounds";

/**
 * The largest picture a picture tool draws, as a pixel count. The default is the model's usual size; Settings > Tools
 * may set a square size instead. Every choice is capped to IMAGE_MAX_AREA. A picture over the limit is drawn smaller,
 * with its shape kept.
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
 * size's pixels, so its side is exact). Never above IMAGE_MAX_AREA, whatever the usual size or the setting.
 */
export function pictureLimitOf(usual: ImageSize, maxPixels: number | null): PictureLimit {
  const area = Math.min(maxPixels ?? areaOf(usual), IMAGE_MAX_AREA);
  if (area === areaOf(usual)) {
    return { area, size: { width: usual.width, height: usual.height } };
  }
  const side = Math.round(Math.sqrt(area));
  return { area, size: { width: side, height: side } };
}

/** The Playground's own limit: IMAGE_MAX_AREA, as a square. Every text to image and image to image job keeps to it. */
const PLAYGROUND_LIMIT: PictureLimit = {
  area: IMAGE_MAX_AREA,
  size: { width: IMAGE_MAX_SIDE, height: IMAGE_MAX_SIDE },
};

/**
 * A Playground size kept within IMAGE_MAX_AREA: a size at or under it is unchanged, a larger one is reduced with its
 * shape kept, each side rounded down to `step`. Used wherever a size is chosen or sent to a job.
 */
export function withinPictureLimit(size: ImageSize, step: number = IMAGE_SIZE_STEP): ImageSize {
  return capPictureSize(size, PLAYGROUND_LIMIT, step);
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
