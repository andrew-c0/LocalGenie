/**
 * The limits Settings > Tools sets for the picture tools: the steps a picture takes and the largest picture it may be.
 * Null is the model's own value. Stored values are read defensively: anything that is not a value Settings offers
 * reads as null.
 */

export interface PictureToolLimits {
  /** Sampling steps, or null for the model's default. */
  steps: number | null;
  /** The largest picture as a pixel count, or null for the model's usual size. */
  maxPixels: number | null;
}

export const NO_PICTURE_LIMITS: PictureToolLimits = { steps: null, maxPixels: null };

export const STEPS_MIN = 1;
export const STEPS_MAX = 50;

/** The sides of the largest pictures Settings offers, as squares. */
export const LARGEST_PICTURE_SIDES: readonly number[] = [512, 768, 1024, 1536, 2048];

const LARGEST_PICTURE_AREAS: readonly number[] = LARGEST_PICTURE_SIDES.map((side) => side * side);

/** A saved step count: a whole number from STEPS_MIN to STEPS_MAX. Anything else is null. */
export function parseSteps(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isInteger(raw)) return null;
  return raw >= STEPS_MIN && raw <= STEPS_MAX ? raw : null;
}

/** A saved largest picture: one of the pixel counts Settings offers. Anything else is null. */
export function parseMaxPixels(raw: unknown): number | null {
  return typeof raw === "number" && LARGEST_PICTURE_AREAS.includes(raw) ? raw : null;
}
