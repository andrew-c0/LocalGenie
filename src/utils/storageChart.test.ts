import { describe, expect, it } from "vitest";
import {
  DONUT_FILLS,
  DONUT_GAP,
  donutArc,
  donutDescription,
  donutGap,
  donutSlices,
  formatShare,
  ringFractionAt,
  type StorageLegendRow,
  sliceIdAt,
  storageLegendRows,
} from "./storageChart";
import type { StorageView } from "./storageUsage";

const CIRCLE = 300;

describe("formatShare", () => {
  it("shows nothing as 0% and a sliver as under 1%, never as 0%", () => {
    expect(formatShare(0)).toBe("0%");
    expect(formatShare(0.004)).toBe("<1%");
  });

  it("rounds the rest to a whole percentage", () => {
    expect(formatShare(0.456)).toBe("46%");
    expect(formatShare(1)).toBe("100%");
  });
});

describe("donutSlices", () => {
  it("gives each slice its share of the total and the place where it starts", () => {
    const slices = donutSlices([100, 300], 400);
    expect(slices.map((slice) => slice.share)).toEqual([0.25, 0.75]);
    expect(slices.map((slice) => slice.start)).toEqual([0, 0.25]);
  });

  it("gives every slice a share of 0 when the total is 0, and still a fill", () => {
    const slices = donutSlices([0, 0], 0);
    expect(slices.map((slice) => slice.share)).toEqual([0, 0]);
    expect(slices.every((slice) => DONUT_FILLS.includes(slice.fill))).toBe(true);
  });

  it("treats a negative size as nothing", () => {
    expect(donutSlices([-50, 100], 100)[0].share).toBe(0);
  });

  it("repeats the palette when there are more slices than colours", () => {
    const slices = donutSlices([1, 1, 1, 1, 1, 1], 6);
    expect(slices[DONUT_FILLS.length].fill).toBe(slices[0].fill);
  });

  it("gives shares that add up to 1 when there is data", () => {
    const shares = donutSlices([10, 20, 70], 100).map((slice) => slice.share);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
  });
});

describe("donutGap", () => {
  it("leaves no gap for a single slice, which is a whole ring", () => {
    expect(donutGap([1, 0])).toBe(0);
  });

  it("leaves the gap between slices when two or more have data", () => {
    expect(donutGap([0.5, 0.5])).toBe(DONUT_GAP);
  });

  it("leaves no gap when nothing has data", () => {
    expect(donutGap([0, 0])).toBe(0);
  });
});

describe("donutArc", () => {
  it("draws no stroke for a slice with no data", () => {
    expect(donutArc({ share: 0, start: 0.5, fill: "x" }, CIRCLE, DONUT_GAP).length).toBe(0);
  });

  it("shortens a slice by the gap and starts it where the slice starts", () => {
    const arc = donutArc({ share: 0.5, start: 0.25, fill: "x" }, CIRCLE, DONUT_GAP);
    expect(arc.length).toBe(0.5 * CIRCLE - DONUT_GAP);
    expect(arc.offset).toBe(-0.25 * CIRCLE);
  });

  it("keeps a sliver shorter than the gap at its full length, so it stays visible", () => {
    const arc = donutArc({ share: 0.001, start: 0, fill: "x" }, CIRCLE, DONUT_GAP);
    expect(arc.length).toBeCloseTo(0.001 * CIRCLE);
    expect(arc.length).toBeGreaterThan(0);
  });
});

describe("ringFractionAt", () => {
  it("counts clockwise from twelve o'clock, where the slices start", () => {
    expect(ringFractionAt(0, -1)).toBeCloseTo(0);
    expect(ringFractionAt(1, 0)).toBeCloseTo(0.25);
    expect(ringFractionAt(0, 1)).toBeCloseTo(0.5);
    expect(ringFractionAt(-1, 0)).toBeCloseTo(0.75);
  });

  it("keeps the result in the range 0 to 1 just before twelve o'clock", () => {
    const fraction = ringFractionAt(-0.01, -1);
    expect(fraction).toBeGreaterThan(0.99);
    expect(fraction).toBeLessThan(1);
  });
});

describe("sliceIdAt", () => {
  const RING = 50;
  const HALF_STROKE = 7;
  const slice = (id: string, start: number, share: number): StorageLegendRow => ({
    id,
    label: id,
    description: "",
    path: "",
    size: "",
    shareText: "",
    fill: "",
    start,
    share,
  });
  const rows = [slice("a", 0, 0.25), slice("b", 0.25, 0.75)];

  it("finds the slice under a point on the ring", () => {
    expect(sliceIdAt(rows, 0, -RING, RING, HALF_STROKE)).toBe("a");
    expect(sliceIdAt(rows, RING, 0, RING, HALF_STROKE)).toBe("b");
  });

  it("returns null in the hole and outside the ring", () => {
    expect(sliceIdAt(rows, 0, -10, RING, HALF_STROKE)).toBeNull();
    expect(sliceIdAt(rows, 0, -70, RING, HALF_STROKE)).toBeNull();
  });

  it("skips a location with no data", () => {
    const withEmpty = [slice("empty", 0, 0), slice("full", 0, 1)];
    expect(sliceIdAt(withEmpty, 0, -RING, RING, HALF_STROKE)).toBe("full");
  });
});

describe("storageLegendRows", () => {
  const view: StorageView = {
    groups: [
      {
        policy: "always",
        rows: [
          {
            id: "database",
            label: "Application database",
            description: "Chats",
            path: "C:/data/db",
            bytes: 100,
            size: "100 B",
          },
        ],
      },
      {
        policy: "optional",
        rows: [
          {
            id: "benchmark-files",
            label: "Benchmark files",
            description: "",
            path: "C:/data/bench",
            bytes: 300,
            size: "300 B",
          },
        ],
      },
    ],
    totalBytes: 400,
    total: "400 B",
  };

  it("lists the rows in one list, in the view's order, with each row's share and fill", () => {
    const rows = storageLegendRows(view);
    expect(rows.map((row) => row.id)).toEqual(["database", "benchmark-files"]);
    const [first, second] = rows;
    expect(first.shareText).toBe("25%");
    expect(second.shareText).toBe("75%");
    expect(second.start).toBeCloseTo(0.25);
    expect(first.fill).not.toBe(second.fill);
  });

  it("shows 0% for every row when the total is 0", () => {
    const empty: StorageView = { ...view, totalBytes: 0, total: "0 B" };
    const rows = storageLegendRows(empty);
    expect(rows.map((row) => row.shareText)).toEqual(["0%", "0%"]);
  });
});

describe("donutDescription", () => {
  it("names the total and each location with its size and share", () => {
    const rows = storageLegendRows({
      groups: [
        {
          policy: "always",
          rows: [
            {
              id: "a",
              label: "Database",
              description: "",
              path: "",
              bytes: 1,
              size: "1 MB",
            },
          ],
        },
      ],
      totalBytes: 1,
      total: "1 MB",
    });
    expect(donutDescription(rows, "1 MB")).toBe(
      "Storage on this device: 1 MB in total. Database 1 MB, 100%.",
    );
  });

  it("says so when there are no locations", () => {
    expect(donutDescription([], "0 B")).toBe("No storage locations on this device.");
  });
});
