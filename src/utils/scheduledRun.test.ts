import { describe, expect, it } from "vitest";
import {
  conversationKeepLabel,
  HISTORY_OFF_HELP,
  HISTORY_ON_HELP,
  runDividerTypeOf,
  scheduledRunLine,
  scheduledRunText,
} from "./scheduledRun";
import {
  isFreshRunLine,
  isScheduledRunLine,
  SCHEDULED_RUN_CONTINUES,
  SCHEDULED_RUN_FRESH,
} from "./systemEvents";

describe("runDividerTypeOf", () => {
  it("uses the continuing type when the run uses the earlier runs", () => {
    expect(runDividerTypeOf(true)).toBe(SCHEDULED_RUN_CONTINUES);
  });

  it("uses the fresh type when the run does not use the earlier runs", () => {
    expect(runDividerTypeOf(false)).toBe(SCHEDULED_RUN_FRESH);
  });

  it("uses two different types, so the cut is self-describing", () => {
    expect(SCHEDULED_RUN_CONTINUES).not.toBe(SCHEDULED_RUN_FRESH);
  });
});

describe("scheduledRunLine", () => {
  const at = new Date(2026, 5, 10, 8, 0, 0).getTime();

  it("is a system line of the given type, dated at the run", () => {
    const line = scheduledRunLine(SCHEDULED_RUN_FRESH, at);
    expect(line).toMatchObject({
      role: "system",
      kind: "system",
      systemType: SCHEDULED_RUN_FRESH,
      timestamp: at,
    });
    expect(line.id).not.toBe("");
  });

  it("reads as the run's label with its local date and time", () => {
    expect(scheduledRunLine(SCHEDULED_RUN_CONTINUES, at).content).toBe(scheduledRunText(at));
    expect(scheduledRunText(at)).toBe(`Scheduled run · ${new Date(at).toLocaleString()}`);
  });

  it("is recognised as a scheduled run line, of either type, and as a fresh one only for the fresh type", () => {
    expect(isScheduledRunLine(scheduledRunLine(SCHEDULED_RUN_CONTINUES, at))).toBe(true);
    expect(isScheduledRunLine(scheduledRunLine(SCHEDULED_RUN_FRESH, at))).toBe(true);
    expect(isFreshRunLine(scheduledRunLine(SCHEDULED_RUN_CONTINUES, at))).toBe(false);
    expect(isFreshRunLine(scheduledRunLine(SCHEDULED_RUN_FRESH, at))).toBe(true);
  });
});

describe("conversationKeepLabel", () => {
  it("names a new conversation each run when the runs do not share one", () => {
    expect(conversationKeepLabel(false, false)).toBe("New conversation each run");
  });

  it("names one conversation, and the context when the earlier runs are used", () => {
    expect(conversationKeepLabel(true, false)).toBe("One conversation");
    expect(conversationKeepLabel(true, true)).toBe("One conversation, earlier runs as context");
  });
});

describe("the history help", () => {
  it("says what each setting does to the model", () => {
    expect(HISTORY_OFF_HELP).toBe(
      "The history stays on screen, but the model only sees the current run.",
    );
    expect(HISTORY_ON_HELP).toContain("The model also sees earlier runs.");
  });
});
