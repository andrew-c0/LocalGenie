import { describe, expect, it } from "vitest";
import { formatClockTime, formatHourMinute } from "./dateTime";
import { scheduleDetailRowsOf, scheduleModelOf, skillNamesOf } from "./scheduleDetails";
import { scheduleFixture } from "./testFixtures";

describe("skillNamesOf", () => {
  const skills = [
    { id: "a", name: "Summarise" },
    { id: "b", name: "Translate" },
  ];

  it("names the skills in the schedule's order", () => {
    expect(skillNamesOf(["b", "a"], skills)).toBe("Translate, Summarise");
  });

  it("reads a skill that no longer exists as removed, and none as None", () => {
    expect(skillNamesOf(["a", "gone"], skills)).toBe("Summarise, Removed skill");
    expect(skillNamesOf([], skills)).toBe("None");
  });
});

describe("scheduleModelOf", () => {
  it("names the loaded model for no choice, or the short name of the one chosen", () => {
    expect(scheduleModelOf(null)).toBe("The model that is loaded");
    expect(scheduleModelOf("org/Llama-3-8B")).toBe("Llama-3-8B");
  });
});

describe("scheduleDetailRowsOf", () => {
  const now = new Date(2026, 11, 14, 12).getTime();

  function rowValue(
    rows: ReturnType<typeof scheduleDetailRowsOf>,
    label: string,
  ): string | undefined {
    return rows.find((row) => row.label === label)?.value;
  }

  it("lists the details in the order the expanded schedule shows them", () => {
    const rows = scheduleDetailRowsOf(scheduleFixture({ id: "s" }), [], now);
    expect(rows.map((row) => row.label)).toEqual([
      "Repeats",
      "Next run",
      "Conversations",
      "Goal",
      "Skills",
      "Model",
      "Memory",
      "Last run",
    ]);
  });

  it("reads the repeat, the memory and the conversation setting in words", () => {
    const rows = scheduleDetailRowsOf(scheduleFixture({ id: "s", useMemory: false }), [], now);
    expect(rowValue(rows, "Repeats")).toBe(`Every day at ${formatHourMinute("08:00")}`);
    expect(rowValue(rows, "Memory")).toBe("Not used");
    expect(rowValue(rows, "Conversations")).toBe("New conversation each run");
  });

  it("shows Off for the next run of a disabled schedule, and No run yet before the first run", () => {
    const rows = scheduleDetailRowsOf(scheduleFixture({ id: "s", enabled: false }), [], now);
    expect(rowValue(rows, "Next run")).toBe("Off");
    expect(rowValue(rows, "Last run")).toBe("No run yet");
  });

  it("gives the last run's time with its outcome", () => {
    const lastRunAt = new Date(2026, 11, 14, 8, 5).getTime();
    const rows = scheduleDetailRowsOf(
      scheduleFixture({ id: "s", lastRunAt, lastOutcome: "Started a conversation." }),
      [],
      now,
    );
    expect(rowValue(rows, "Last run")).toBe(
      `Today ${formatClockTime(lastRunAt)}. Started a conversation.`,
    );
  });
});
