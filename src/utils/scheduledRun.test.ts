import { describe, expect, it } from "vitest";
import type { Message } from "../types";
import { formatDateTime } from "./dateTime";
import {
  conversationKeepLabel,
  HISTORY_OFF_HELP,
  HISTORY_ON_HELP,
  latestRunIdOf,
  runDividerTypeOf,
  scheduledRunLine,
  scheduledRunText,
  watchRunOf,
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
    expect(scheduledRunText(at)).toBe(`Scheduled run · ${formatDateTime(at)}`);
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
      "The history stays on screen, but the model only sees the current run, the result of the last run and the notes it kept. The notes carry over between runs.",
    );
    expect(HISTORY_ON_HELP).toContain("The model also sees earlier runs.");
    expect(HISTORY_ON_HELP).toContain("The notes carry over between runs too.");
  });
});

describe("watchRunOf", () => {
  const msg = (id: string, content = "hi"): Message => ({
    id,
    role: "user" as const,
    kind: "text" as const,
    content,
    timestamp: 1,
  });
  const scheduled = { id: "task-1", scheduleId: "sched-1" };

  it("is null for a conversation started by hand, whatever its messages", () => {
    const divider = scheduledRunLine(SCHEDULED_RUN_FRESH, 1);
    expect(watchRunOf({ id: "task-2", scheduleId: null }, [divider])).toBeNull();
  });

  it("scopes a scheduled conversation to its schedule and uses the newest divider as the run", () => {
    const first = scheduledRunLine(SCHEDULED_RUN_CONTINUES, 1);
    const second = scheduledRunLine(SCHEDULED_RUN_CONTINUES, 2);
    const messages = [first, msg("a"), second, msg("b")];
    expect(watchRunOf(scheduled, messages)).toEqual({ scope: "sched-1", run: second.id });
  });

  it("keeps the same run for a manual follow-up, which adds no divider", () => {
    const divider = scheduledRunLine(SCHEDULED_RUN_FRESH, 1);
    const before = watchRunOf(scheduled, [divider, msg("a")]);
    const after = watchRunOf(scheduled, [divider, msg("a"), msg("follow-up")]);
    expect(after).toEqual(before);
  });

  it("uses the conversation id as the run when no divider exists (a new conversation each run)", () => {
    expect(watchRunOf(scheduled, [msg("a")])).toEqual({ scope: "sched-1", run: "task-1" });
  });

  it("gives a different run id after a new divider is added", () => {
    const old = scheduledRunLine(SCHEDULED_RUN_FRESH, 1);
    const next = scheduledRunLine(SCHEDULED_RUN_FRESH, 2);
    expect(latestRunIdOf([old])).toBe(old.id);
    expect(latestRunIdOf([old, next])).not.toBe(old.id);
    expect(latestRunIdOf([msg("a")])).toBeUndefined();
  });
});
