import type { StorageView } from "./storageUsage";

/** The donut's slice fills: Fluent palette tokens, in slice order. They are solid in both the light and dark themes. */
export const DONUT_FILLS: readonly string[] = [
  "var(--colorPaletteGreenBackground3)",
  "var(--colorPaletteDarkOrangeBackground3)",
  "var(--colorPaletteBerryBackground3)",
  "var(--colorPaletteYellowBackground3)",
  "var(--colorPaletteRedBackground3)",
];

/** The gap left between two slices, in the donut's viewBox units (the ring is drawn on a 120-unit box). */
export const DONUT_GAP = 2;

/** One slice of the ring: its share of the total, where it starts (0 to 1 of the circle) and its fill. */
export interface DonutSlice {
  share: number;
  start: number;
  fill: string;
}

/** One legend row: the location's text and size, and the slice that stands for it. */
export interface StorageLegendRow extends DonutSlice {
  id: string;
  label: string;
  description: string;
  path: string;
  size: string;
  shareText: string;
}

/** The fill of the slice at `index`. The palette repeats when there are more slices than colours. */
function fillFor(index: number): string {
  return DONUT_FILLS[index % DONUT_FILLS.length];
}

/**
 * The share of the total as the legend shows it: "0%" for nothing, "<1%" for a sliver, otherwise a whole
 * percentage. A sliver is never shown as 0%, so a small location still reads as having some data.
 */
export function formatShare(share: number): string {
  if (share <= 0) return "0%";
  if (share < 0.01) return "<1%";
  return `${Math.round(share * 100)}%`;
}

/**
 * The slices for a list of sizes, in order. Each takes its share of `total` and starts where the one before
 * it ends. With a zero total every share is 0, so the ring is empty but each row still has its fill.
 */
export function donutSlices(bytes: number[], total: number): DonutSlice[] {
  const slices: DonutSlice[] = [];
  let start = 0;
  bytes.forEach((value, index) => {
    const share = total > 0 ? Math.max(0, value) / total : 0;
    slices.push({ share, start, fill: fillFor(index) });
    start += share;
  });
  return slices;
}

/**
 * The gap to leave between slices. Only when two or more slices have data: a single full ring has no
 * neighbour to be separated from.
 */
export function donutGap(shares: number[]): number {
  return shares.filter((share) => share > 0).length > 1 ? DONUT_GAP : 0;
}

/**
 * The stroke of one slice on a circle of `circumference`: the dash length and the offset that starts it. A
 * slice with no data has no length. A sliver shorter than the gap keeps its full length, so it stays visible.
 */
export function donutArc(
  slice: DonutSlice,
  circumference: number,
  gap: number,
): { length: number; offset: number } {
  if (slice.share <= 0) return { length: 0, offset: 0 };
  const full = slice.share * circumference;
  const length = full > gap ? full - gap : full;
  return { length, offset: -slice.start * circumference };
}

/**
 * Where a point sits round the ring, from 0 to 1 of the way clockwise from twelve o'clock, where the slices
 * start. `dx` and `dy` are the point's offset from the ring's centre, with y growing downwards as in SVG.
 */
export function ringFractionAt(dx: number, dy: number): number {
  const fromTwelve = Math.atan2(dx, -dy);
  return (((fromTwelve / (2 * Math.PI)) % 1) + 1) % 1;
}

/**
 * The location whose slice covers a point on the ring, or null when the point is off the ring's stroke (the
 * hole and the outside are not slices). `dx` and `dy` are as for `ringFractionAt`; the ring is `radius` wide
 * from its centre line by `halfStroke` either side.
 */
export function sliceIdAt(
  rows: StorageLegendRow[],
  dx: number,
  dy: number,
  radius: number,
  halfStroke: number,
): string | null {
  if (Math.abs(Math.hypot(dx, dy) - radius) > halfStroke) return null;
  const fraction = ringFractionAt(dx, dy);
  const row = rows.find(
    (candidate) =>
      candidate.share > 0 &&
      fraction >= candidate.start &&
      fraction < candidate.start + candidate.share,
  );
  return row?.id ?? null;
}

/**
 * The legend rows of the view as one list, in the view's order (the uninstall groups, one after the other).
 * Fills and shares follow that order, so each row's slice is the one the ring draws for it.
 */
export function storageLegendRows(view: StorageView): StorageLegendRow[] {
  const rows = view.groups.flatMap((group) => group.rows);
  const slices = donutSlices(
    rows.map((row) => row.bytes),
    view.totalBytes,
  );
  return rows.map((row, index) => {
    const slice = slices[index];
    return {
      id: row.id,
      label: row.label,
      description: row.description,
      path: row.path,
      size: row.size,
      share: slice.share,
      start: slice.start,
      fill: slice.fill,
      shareText: formatShare(slice.share),
    };
  });
}

/** The text a screen reader gets for the ring: the total, then each location's size and share. */
export function donutDescription(rows: StorageLegendRow[], total: string): string {
  if (rows.length === 0) return "No storage locations on this device.";
  const parts = rows.map((row) => `${row.label} ${row.size}, ${row.shareText}`);
  return `Storage on this device: ${total} in total. ${parts.join("; ")}.`;
}
