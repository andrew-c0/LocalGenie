import { describe, expect, it } from "vitest";
import {
  formatClockTime,
  formatClockTimeWithSeconds,
  formatDate,
  formatDateTime,
  formatHourMinute,
  formatMonthDay,
} from "./dateTime";

const AFTERNOON = new Date(2026, 11, 20, 14, 5, 7);

describe("device clock format", () => {
  it("shows the clock time in the device's locale and 12/24-hour setting", () => {
    expect(formatClockTime(AFTERNOON)).toBe(
      AFTERNOON.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
    );
  });

  it("adds seconds only when asked", () => {
    expect(formatClockTimeWithSeconds(AFTERNOON)).toBe(
      AFTERNOON.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      }),
    );
    expect(formatClockTime(AFTERNOON)).not.toBe(formatClockTimeWithSeconds(AFTERNOON));
  });

  it("accepts epoch milliseconds and ISO strings alike", () => {
    expect(formatClockTime(AFTERNOON.getTime())).toBe(formatClockTime(AFTERNOON));
    expect(formatClockTime(AFTERNOON.toISOString())).toBe(formatClockTime(AFTERNOON));
  });
});

describe("date and time", () => {
  it("shows the date with the year and the clock time", () => {
    const text = formatDateTime(AFTERNOON);
    expect(text).toContain("2026");
    expect(text).toContain(formatClockTime(AFTERNOON) ?? "missing");
  });

  it("shows the calendar date without a time", () => {
    const text = formatDate(AFTERNOON);
    expect(text).toContain("2026");
    expect(text).not.toContain(formatClockTime(AFTERNOON) ?? "missing");
  });

  it("shows a month and day, with the year only when asked", () => {
    const short = formatMonthDay(AFTERNOON);
    expect(short).not.toContain("2026");
    expect(formatMonthDay(AFTERNOON, true)).toContain("2026");
  });

  it("returns null for a missing or invalid value", () => {
    for (const value of [null, undefined, "", "not a date", Number.NaN]) {
      expect(formatClockTime(value)).toBeNull();
      expect(formatClockTimeWithSeconds(value)).toBeNull();
      expect(formatDate(value)).toBeNull();
      expect(formatDateTime(value)).toBeNull();
      expect(formatMonthDay(value)).toBeNull();
    }
  });
});

describe("formatHourMinute", () => {
  it("shows a stored HH:MM time as the device's clock time", () => {
    const morning = new Date(2000, 0, 1, 8, 0);
    expect(formatHourMinute("08:00")).toBe(formatClockTime(morning));
  });

  it("gives the text back when it is not an HH:MM time", () => {
    expect(formatHourMinute("soon")).toBe("soon");
  });
});
