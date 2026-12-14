import { describe, expect, it } from "vitest";
import { dateGroupOf, dayDistance, groupByDate } from "./conversationDates";

/** Noon on 14 December 2026, local time. */
const NOW = new Date(2026, 11, 14, 12).getTime();
const at = (year: number, month: number, day: number, hour = 9) =>
  new Date(year, month, day, hour).getTime();

describe("dayDistance", () => {
  it("counts whole local days", () => {
    expect(dayDistance(at(2026, 11, 14, 1), NOW)).toBe(0);
    expect(dayDistance(at(2026, 11, 13, 23), NOW)).toBe(1);
    expect(dayDistance(at(2026, 11, 7), NOW)).toBe(7);
  });
});

describe("dateGroupOf", () => {
  it("names today and yesterday", () => {
    expect(dateGroupOf(at(2026, 11, 14, 1), NOW)).toEqual({ key: "today", label: "Today" });
    expect(dateGroupOf(at(2026, 11, 13, 22), NOW)).toEqual({
      key: "yesterday",
      label: "Yesterday",
    });
  });

  it("treats a future moment as today", () => {
    expect(dateGroupOf(at(2026, 11, 20), NOW).key).toBe("today");
  });

  it("puts the five days before yesterday under This week", () => {
    expect(dateGroupOf(at(2026, 11, 12), NOW)).toEqual({ key: "week", label: "This week" });
    expect(dateGroupOf(at(2026, 11, 8), NOW)).toEqual({ key: "week", label: "This week" });
  });

  it("names older moments by their month, without the year in the current year", () => {
    const group = dateGroupOf(at(2026, 10, 20), NOW, "en-US");
    expect(group.label).toBe("November");
    expect(group.key).toBe("month-2026-10");
  });

  it("adds the year to a month that is not in the current year", () => {
    const group = dateGroupOf(at(2025, 2, 3), NOW, "en-US");
    expect(group.label).toBe("March 2025");
    expect(group.key).toBe("month-2025-2");
  });
});

describe("groupByDate", () => {
  it("groups items in the order their groups first appear, keeping each group's order", () => {
    const items = [
      { id: "t1", time: at(2026, 11, 14, 11) },
      { id: "y1", time: at(2026, 11, 13, 10) },
      { id: "t2", time: at(2026, 11, 14, 8) },
      { id: "m1", time: at(2026, 10, 2) },
    ];
    const groups = groupByDate(items, (item) => item.time, NOW, "en-US");
    expect(groups.map((group) => group.label)).toEqual(["Today", "Yesterday", "November"]);
    expect(groups[0]?.items.map((item) => item.id)).toEqual(["t1", "t2"]);
  });

  it("returns no groups for no items", () => {
    expect(groupByDate([], () => 0, NOW)).toEqual([]);
  });
});
