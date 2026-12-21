import { describe, expect, it } from "vitest";
import {
  dayStart,
  formatLogDay,
  formatLogTime,
  isDayKey,
  LOG_HISTORY_DAYS,
  localDayKey,
  msUntilNextLocalMidnight,
  selectableDays,
  shiftDay,
  shownDay,
  unselectableDaysInRange,
} from "./serverLogHistory";

const TODAY = "2026-12-14";

describe("localDayKey", () => {
  it("writes the local calendar day, padded", () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("uses the local date at the day boundary, not UTC", () => {
    // Local 00:30 on the 14th is the 14th whatever the offset of the machine.
    expect(localDayKey(new Date(2026, 11, 14, 0, 30))).toBe("2026-12-14");
  });
});

describe("isDayKey and dayStart", () => {
  it("accepts a real YYYY-MM-DD day", () => {
    expect(isDayKey("2026-12-14")).toBe(true);
    expect(isDayKey("2024-02-29")).toBe(true);
  });

  it("rejects malformed and impossible days", () => {
    expect(isDayKey("2026-02-31")).toBe(false);
    expect(isDayKey("2026-1-4")).toBe(false);
    expect(isDayKey("14/12/2026")).toBe(false);
    expect(isDayKey("")).toBe(false);
    expect(dayStart("2026-02-31")).toBeNull();
  });

  it("gives the local midnight that starts the day", () => {
    const start = dayStart("2026-12-14");
    expect(start).not.toBeNull();
    expect(start?.getFullYear()).toBe(2026);
    expect(start?.getMonth()).toBe(11);
    expect(start?.getDate()).toBe(14);
    expect(start?.getHours()).toBe(0);
  });
});

describe("shiftDay", () => {
  it("moves across month and year ends", () => {
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2027-01-01", -1)).toBe("2026-12-31");
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("returns null for a malformed day", () => {
    expect(shiftDay("nope", 1)).toBeNull();
  });
});

describe("selectableDays", () => {
  it("lists the server days newest first, with today added", () => {
    expect(selectableDays(["2026-12-12", "2026-12-10"], TODAY)).toEqual([
      "2026-12-14",
      "2026-12-12",
      "2026-12-10",
    ]);
  });

  it("keeps today once when the server already lists it", () => {
    expect(selectableDays([TODAY, "2026-12-13"], TODAY)).toEqual([TODAY, "2026-12-13"]);
  });

  it("offers today alone before the server days load", () => {
    expect(selectableDays([], TODAY)).toEqual([TODAY]);
  });

  it("uses at most the last seven server days", () => {
    const serverDays = Array.from({ length: 9 }, (_, index) => shiftDay(TODAY, -(index + 1)));
    const days = selectableDays(
      serverDays.filter((day): day is string => day !== null),
      TODAY,
    );
    expect(days).toHaveLength(LOG_HISTORY_DAYS + 1);
    expect(days).not.toContain(shiftDay(TODAY, -8));
  });

  it("drops malformed keys", () => {
    expect(selectableDays(["bad", "2026-12-12"], TODAY)).toEqual([TODAY, "2026-12-12"]);
  });
});

describe("shownDay", () => {
  const selectable = [TODAY, "2026-12-12"];

  it("shows today when nothing is picked", () => {
    expect(shownDay(null, TODAY, selectable)).toBe(TODAY);
  });

  it("shows a picked past day that is selectable", () => {
    expect(shownDay("2026-12-12", TODAY, selectable)).toBe("2026-12-12");
  });

  it("falls back to today for a past day that is no longer listed", () => {
    expect(shownDay("2026-12-01", TODAY, selectable)).toBe(TODAY);
  });

  it("follows the new today after midnight, because today is not stored", () => {
    // The picked day was stored as null, so the next day's date is shown without a reload.
    expect(shownDay(null, "2026-12-15", ["2026-12-15", "2026-12-14"])).toBe("2026-12-15");
  });
});

describe("unselectableDaysInRange", () => {
  it("returns the gaps between the oldest selectable day and today", () => {
    const gaps = unselectableDaysInRange([TODAY, "2026-12-12", "2026-12-10"], TODAY);
    expect(gaps.map(localDayKey)).toEqual(["2026-12-11", "2026-12-13"]);
  });

  it("returns nothing when every day in range is selectable", () => {
    expect(unselectableDaysInRange([TODAY, "2026-12-13"], TODAY)).toEqual([]);
  });

  it("returns nothing when only today is selectable", () => {
    expect(unselectableDaysInRange([TODAY], TODAY)).toEqual([]);
  });
});

describe("msUntilNextLocalMidnight", () => {
  it("counts to the next local midnight", () => {
    const noon = new Date(2026, 11, 14, 12, 0, 0);
    expect(msUntilNextLocalMidnight(noon)).toBe(12 * 60 * 60 * 1000);
  });

  it("is the full day at the start of a day", () => {
    const start = new Date(2026, 11, 14, 0, 0, 0);
    expect(msUntilNextLocalMidnight(start)).toBe(24 * 60 * 60 * 1000);
  });
});

describe("formatLogDay", () => {
  it("names today and yesterday", () => {
    expect(formatLogDay(TODAY, TODAY)).toBe("Today");
    expect(formatLogDay("2026-12-13", TODAY)).toBe("Yesterday");
  });

  it("gives the date for older days", () => {
    const label = formatLogDay("2026-12-10", TODAY);
    expect(label).not.toBe("Today");
    expect(label).not.toBe("Yesterday");
    expect(label).toContain("2026");
  });
});

describe("formatLogTime", () => {
  it("writes the local time with seconds, in the device's clock format", () => {
    const at = new Date(2026, 11, 14, 9, 5, 7).getTime();
    expect(formatLogTime(at)).toBe(
      new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      }).format(at),
    );
  });

  it("does not show a broken value for a bad timestamp", () => {
    expect(formatLogTime(Number.NaN)).toBe("--:--:--");
  });
});
