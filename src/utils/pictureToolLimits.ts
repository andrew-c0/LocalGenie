/**
 * The limits Settings > Tools sets for the picture tools: the steps a picture takes and the largest picture it may be.
 * Null is the model's own value. Stored values are read defensively: anything that is not a value Settings offers
 * reads as null, except a pixel count above the picture limit, which reads as the limit (older saves offered 1536 and
 * 2048 squares).
 */

import { IMAGE_MAX_AREA } from "./imageSizeBounds";

export interface PictureToolLimits {
  /** Sampling steps, or null for the model's default. */
  steps: number | null;
  /** The largest picture as a pixel count, or null for the model's usual size. */
  maxPixels: number | null;
}

export const NO_PICTURE_LIMITS: PictureToolLimits = { steps: null, maxPixels: null };

export const STEPS_MIN = 1;
export const STEPS_MAX = 50;

/** The sides of the largest pictures Settings offers, as squares. The last one is the picture limit's side. */
export const LARGEST_PICTURE_SIDES: readonly number[] = [512, 768, 1024];

const LARGEST_PICTURE_AREAS: readonly number[] = LARGEST_PICTURE_SIDES.map((side) => side * side);

/** A saved step count: a whole number from STEPS_MIN to STEPS_MAX. Anything else is null. */
export function parseSteps(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isInteger(raw)) return null;
  return raw >= STEPS_MIN && raw <= STEPS_MAX ? raw : null;
}

/**
 * A saved largest picture: one of the pixel counts Settings offers, or a larger pixel count, which reads as the picture
 * limit so it is never drawn above it. Anything else is null.
 */
export function parseMaxPixels(raw: unknown): number | null {
  if (typeof raw !== "number") return null;
  if (raw > IMAGE_MAX_AREA) return IMAGE_MAX_AREA;
  return LARGEST_PICTURE_AREAS.includes(raw) ? raw : null;
}
