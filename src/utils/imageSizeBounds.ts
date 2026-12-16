/** Width and height bounds for image jobs. No imports: the size helpers and the Playground both read these. */

/** Width and height must be multiples of this, within the min and max. */
export const IMAGE_SIZE_STEP = 8;
export const IMAGE_SIZE_MIN = 64;
/** The largest single side. The area limit below is the one that usually applies. */
export const IMAGE_SIZE_MAX = 2048;

/**
 * The largest picture an image job may draw, as a pixel count: 1024 x 1024. A stopgap until larger sizes are fixed:
 * 2048 did not finish in testing. The limit is on area, so a wide or tall picture may be bigger on one side.
 */
export const IMAGE_MAX_AREA = 1024 * 1024;

/** The side of the square that IMAGE_MAX_AREA is, for the texts. */
export const IMAGE_MAX_SIDE = Math.round(Math.sqrt(IMAGE_MAX_AREA));
