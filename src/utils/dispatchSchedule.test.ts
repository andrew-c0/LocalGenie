import { describe, expect, it } from "vitest";
import { formatClockTime, formatHourMinute } from "./dateTime";
import {
  describeRecurrence,
  describeScheduleTime,
  nextRunAfter,
  parseRecurrence,
  RECURRENCE_MAX_CHARS,
  type Recurrence,
  RUN_GRACE_MS,
  recurrenceProblem,
  runDisposition,
  serialiseRecurrence,
} from "./dispatchSchedule";

// 10 June 2026 is a Wednesday; 9 June a Tuesday; 13 June a Saturday; 15 June a Monday.
const WED_1200 = new Date(2026, 5, 10, 12, 0, 0);
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

function local(year: number, month: number, day: number, hours: number, minutes = 0): number {
  return new Date(year, month, day, hours, minutes, 0, 0).getTime();
}

describe("parseRecurrence and serialiseRecurrence", () => {
  it("reads each kind of recurrence it wrote", () => {
    const cases: Recurrence[] = [
      { kind: "daily", time: "08:00" },
      { kind: "weekly", days: [1, 3], time: "18:30" },
      { kind: "interval", everyMinutes: 360 },
    ];
    for (const recurrence of cases) {
      expect(parseRecurrence(serialiseRecurrence(recurrence))).toEqual(recurrence);
    }
  });

  it("returns null for text that is not JSON or not an object", () => {
    expect(parseRecurrence("not json")).toBeNull();
    expect(parseRecurrence("")).toBeNull();
    expect(parseRecurrence("42")).toBeNull();
    expect(parseRecurrence("null")).toBeNull();
  });

  it("returns null for an unknown kind or missing fields", () => {
    expect(parseRecurrence('{"kind":"monthly","time":"08:00"}')).toBeNull();
    expect(parseRecurrence('{"kind":"daily"}')).toBeNull();
    expect(parseRecurrence('{"kind":"weekly","time":"08:00"}')).toBeNull();
    expect(parseRecurrence('{"kind":"interval"}')).toBeNull();
  });

  it("returns null for a time that is not HH:MM on the clock", () => {
    expect(parseRecurrence('{"kind":"daily","time":"8:00"}')).toBeNull();
    expect(parseRecurrence('{"kind":"daily","time":"24:00"}')).toBeNull();
    expect(parseRecurrence('{"kind":"daily","time":"12:60"}')).toBeNull();
  });

  it("returns null for weekdays outside 0 to 6, empty days, or mixed types", () => {
    expect(parseRecurrence('{"kind":"weekly","days":[],"time":"08:00"}')).toBeNull();
    expect(parseRecurrence('{"kind":"weekly","days":[7],"time":"08:00"}')).toBeNull();
    expect(parseRecurrence('{"kind":"weekly","days":[1,"2"],"time":"08:00"}')).toBeNull();
  });

  it("returns null for an interval outside 5 minutes to 7 days, or not whole", () => {
    expect(parseRecurrence('{"kind":"interval","everyMinutes":4}')).toBeNull();
    expect(parseRecurrence('{"kind":"interval","everyMinutes":10081}')).toBeNull();
    expect(parseRecurrence('{"kind":"interval","everyMinutes":5.5}')).toBeNull();
    expect(parseRecurrence('{"kind":"interval","everyMinutes":5}')).toEqual({
      kind: "interval",
      everyMinutes: 5,
    });
    expect(parseRecurrence('{"kind":"interval","everyMinutes":10080}')).toEqual({
      kind: "interval",
      everyMinutes: 10080,
    });
  });

  it("returns null for text longer than the backend keeps", () => {
    const padded = `${" ".repeat(RECURRENCE_MAX_CHARS)}{"kind":"daily","time":"08:00"}`;
    expect(parseRecurrence(padded)).toBeNull();
  });
});

describe("recurrenceProblem", () => {
  it("passes valid recurrences and names the problem otherwise", () => {
    expect(recurrenceProblem({ kind: "daily", time: "00:00" })).toBeNull();
    expect(recurrenceProblem({ kind: "daily", time: "25:00" })).toBe("Pick a time as HH:MM.");
    expect(recurrenceProblem({ kind: "weekly", days: [], time: "08:00" })).toBe(
      "Pick at least one day.",
    );
    expect(recurrenceProblem({ kind: "weekly", days: [9], time: "08:00" })).toBe(
      "Pick days from Sunday to Saturday.",
    );
    expect(recurrenceProblem({ kind: "interval", everyMinutes: 4 })).toBe(
      "Repeat every 5 minutes to 7 days.",
    );
    expect(recurrenceProblem({ kind: "interval", everyMinutes: Number.NaN })).not.toBeNull();
  });
});

describe("describeRecurrence", () => {
  it("describes daily, weekly and interval recurrences in words", () => {
    expect(describeRecurrence({ kind: "daily", time: "08:00" })).toBe(
      `Every day at ${formatHourMinute("08:00")}`,
    );
    expect(describeRecurrence({ kind: "weekly", days: [3, 1], time: "18:30" })).toBe(
      `Mon, Wed at ${formatHourMinute("18:30")}`,
    );
    expect(describeRecurrence({ kind: "interval", everyMinutes: 360 })).toBe("Every 6 hours");
    expect(describeRecurrence({ kind: "interval", everyMinutes: 60 })).toBe("Every hour");
    expect(describeRecurrence({ kind: "interval", everyMinutes: 45 })).toBe("Every 45 minutes");
  });

  it("lists a weekday once, in week order", () => {
    expect(describeRecurrence({ kind: "weekly", days: [5, 1, 5], time: "09:00" })).toBe(
      `Mon, Fri at ${formatHourMinute("09:00")}`,
    );
  });
});

describe("nextRunAfter", () => {
  it("gives the next clock time, the same day when it is still ahead", () => {
    const from = new Date(2026, 5, 10, 7, 0);
    expect(nextRunAfter({ kind: "daily", time: "08:00" }, from)).toBe(local(2026, 5, 10, 8));
  });

  it("moves to the next day once the time has passed, and is strictly after `from`", () => {
    expect(nextRunAfter({ kind: "daily", time: "08:00" }, WED_1200)).toBe(local(2026, 5, 11, 8));
    const exactly = new Date(2026, 5, 10, 8, 0);
    expect(nextRunAfter({ kind: "daily", time: "08:00" }, exactly)).toBe(local(2026, 5, 11, 8));
  });

  it("wraps a weekly recurrence to the next week", () => {
    // Saturday 13 June, the next Monday is 15 June.
    const saturday = new Date(2026, 5, 13, 12, 0);
    expect(nextRunAfter({ kind: "weekly", days: [1], time: "08:00" }, saturday)).toBe(
      local(2026, 5, 15, 8),
    );
  });

  it("picks the first chosen weekday, and today only while the time is ahead", () => {
    const tuesday = new Date(2026, 5, 9, 12, 0);
    expect(nextRunAfter({ kind: "weekly", days: [1, 3], time: "18:30" }, tuesday)).toBe(
      local(2026, 5, 10, 18, 30),
    );
    const wednesdayLate = new Date(2026, 5, 10, 19, 0);
    expect(nextRunAfter({ kind: "weekly", days: [3], time: "18:30" }, wednesdayLate)).toBe(
      local(2026, 5, 17, 18, 30),
    );
  });

  it("keeps the clock time across a month end", () => {
    const newYearsEve = new Date(2026, 0, 31, 20, 0);
    expect(nextRunAfter({ kind: "daily", time: "08:00" }, newYearsEve)).toBe(local(2026, 1, 1, 8));
  });

  it("keeps the clock time across a daylight saving change", () => {
    // 7 March 2026: the clocks change on the 8th in many zones and not in others. The clock time holds either way.
    const before = new Date(2026, 2, 7, 9, 0);
    const next = new Date(nextRunAfter({ kind: "daily", time: "08:00" }, before));
    expect(next.getDate()).toBe(8);
    expect(next.getMonth()).toBe(2);
    expect(next.getHours()).toBe(8);
    expect(next.getMinutes()).toBe(0);
  });

  it("counts an interval from `from` as an elapsed span", () => {
    expect(nextRunAfter({ kind: "interval", everyMinutes: 360 }, WED_1200)).toBe(
      WED_1200.getTime() + 6 * HOUR,
    );
  });
});

describe("runDisposition", () => {
  const DUE = local(2026, 5, 10, 8);

  it("is not due with no due time, or before it", () => {
    expect(runDisposition(null, DUE, RUN_GRACE_MS)).toBe("not-due");
    expect(runDisposition(DUE, DUE - 1, RUN_GRACE_MS)).toBe("not-due");
  });

  it("runs at the due time and up to the grace window after it", () => {
    expect(runDisposition(DUE, DUE, RUN_GRACE_MS)).toBe("run");
    expect(runDisposition(DUE, DUE + RUN_GRACE_MS, RUN_GRACE_MS)).toBe("run");
  });

  it("counts a run as missed once it is later than the grace window", () => {
    expect(runDisposition(DUE, DUE + RUN_GRACE_MS + 1, RUN_GRACE_MS)).toBe("missed");
    expect(runDisposition(DUE, DUE + 3 * HOUR, RUN_GRACE_MS)).toBe("missed");
  });

  it("uses a five minute grace", () => {
    expect(RUN_GRACE_MS).toBe(5 * MINUTE);
  });
});

/** The clock time as the device shows it, for example `6:30 PM`. */
function clock(hours: number, minutes: number): string {
  return formatClockTime(local(2026, 5, 1, hours, minutes)) ?? "";
}

describe("describeScheduleTime", () => {
  const now = WED_1200.getTime();

  it("says today, tomorrow and yesterday with the clock time", () => {
    expect(describeScheduleTime(local(2026, 5, 10, 18, 30), now)).toBe(`Today ${clock(18, 30)}`);
    expect(describeScheduleTime(local(2026, 5, 11, 8, 0), now)).toBe(`Tomorrow ${clock(8, 0)}`);
    expect(describeScheduleTime(local(2026, 5, 9, 20, 15), now)).toBe(`Yesterday ${clock(20, 15)}`);
  });

  it("names a weekday within the week", () => {
    // Saturday 13 June, three days on.
    expect(describeScheduleTime(local(2026, 5, 13, 8, 0), now)).toBe(`Sat ${clock(8, 0)}`);
  });

  it("gives a date further away, with the clock time", () => {
    const text = describeScheduleTime(local(2026, 5, 25, 8, 0), now);
    expect(text.endsWith(` ${clock(8, 0)}`)).toBe(true);
    expect(text.startsWith("Today")).toBe(false);
    expect(text.startsWith("Tomorrow")).toBe(false);
  });
});
