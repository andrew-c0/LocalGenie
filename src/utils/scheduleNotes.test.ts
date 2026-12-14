import { describe, expect, it } from "vitest";
import type { DispatchTask } from "../types";
import { clearNotesMessage, clearNotesStateOf, lastTaskOf } from "./scheduleNotes";

type Task = Pick<DispatchTask, "id" | "notes" | "status">;

const DONE_WITH_NOTES: Pick<DispatchTask, "notes" | "status"> = {
  notes: "1. read",
  status: "done",
};

describe("clearNotesStateOf", () => {
  it("can clear a finished conversation that holds notes", () => {
    expect(clearNotesStateOf(DONE_WITH_NOTES)).toEqual({ canClear: true, reason: null });
  });

  it("can clear a stopped or failed conversation that holds notes", () => {
    expect(clearNotesStateOf({ notes: "x", status: "stopped" }).canClear).toBe(true);
    expect(clearNotesStateOf({ notes: "x", status: "failed" }).canClear).toBe(true);
  });

  it("is off with a reason when there is no last conversation", () => {
    const state = clearNotesStateOf(undefined);
    expect(state.canClear).toBe(false);
    expect(state.reason).toBe("There are no notes to clear.");
  });

  it("is off when the conversation has no notes or only blank ones", () => {
    expect(clearNotesStateOf({ notes: "", status: "done" }).canClear).toBe(false);
    expect(clearNotesStateOf({ notes: "  \n", status: "done" }).canClear).toBe(false);
    expect(clearNotesStateOf({ notes: "", status: "done" }).reason).toBe(
      "There are no notes to clear.",
    );
  });

  it.each(["queued", "running", "needs_you"] as const)(
    "is off with a reason while the conversation is %s",
    (status) => {
      const state = clearNotesStateOf({ notes: "x", status });
      expect(state.canClear).toBe(false);
      expect(state.reason).toMatch(/queued or running/);
    },
  );
});

describe("clearNotesMessage", () => {
  it("names the schedule, what goes, what stays and that it cannot be undone", () => {
    const text = clearNotesMessage("Morning mail");
    expect(text).toContain('"Morning mail"');
    expect(text).toContain("cannot be undone");
    expect(text).toContain("The runs and messages stay.");
  });
});

describe("lastTaskOf", () => {
  const tasks: Task[] = [
    { id: "t1", notes: "a", status: "done" },
    { id: "t2", notes: "", status: "done" },
  ];

  it("finds the conversation the schedule's last run started", () => {
    expect(lastTaskOf(tasks, { lastTaskId: "t2" })?.id).toBe("t2");
  });

  it("is undefined when the schedule has no last run or its conversation was deleted", () => {
    expect(lastTaskOf(tasks, { lastTaskId: null })).toBeUndefined();
    expect(lastTaskOf(tasks, { lastTaskId: "gone" })).toBeUndefined();
  });
});
