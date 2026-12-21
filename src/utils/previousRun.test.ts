import { describe, expect, it } from "vitest";
import type { DispatchTask } from "../types";
import { formatDateTime } from "./dateTime";
import {
  PREVIOUS_RESULT_MAX_CHARS,
  previousResultOf,
  runPromptOf,
  withoutPreviousResult,
} from "./previousRun";

type Previous = Pick<DispatchTask, "status" | "report" | "finishedAt" | "createdAt">;

const FINISHED: Previous = {
  status: "done",
  report: "Prices fell.",
  finishedAt: 5_000,
  createdAt: 1,
};

describe("previousResultOf", () => {
  it("gives the report of a done run, with the time it finished", () => {
    expect(previousResultOf(FINISHED, false)).toEqual({ report: "Prices fell.", at: 5_000 });
  });

  it("falls back to the creation time when the run has no finish time", () => {
    expect(previousResultOf({ ...FINISHED, finishedAt: null }, false)?.at).toBe(1);
  });

  it("gives nothing when there is no previous conversation", () => {
    expect(previousResultOf(undefined, false)).toBeNull();
  });

  it("gives nothing when the previous run is not done", () => {
    for (const status of ["running", "failed", "stopped", "needs_you", "queued"] as const) {
      expect(previousResultOf({ ...FINISHED, status }, false)).toBeNull();
    }
  });

  it("gives nothing when the previous run has no report or an empty one", () => {
    expect(previousResultOf({ ...FINISHED, report: null }, false)).toBeNull();
    expect(previousResultOf({ ...FINISHED, report: "  \n " }, false)).toBeNull();
    expect(
      previousResultOf({ ...FINISHED, report: "<think>only thinking</think>" }, false),
    ).toBeNull();
  });

  it("gives nothing when the run uses the earlier runs as context, which already show it", () => {
    expect(previousResultOf(FINISHED, true)).toBeNull();
  });

  it("leaves the thinking out of the report", () => {
    const report = "<think>private steps</think>\nThe answer.";
    expect(previousResultOf({ ...FINISHED, report }, false)?.report).toBe("The answer.");
  });

  it("cuts the report to the maximum, counting characters", () => {
    const long = "é".repeat(PREVIOUS_RESULT_MAX_CHARS + 50);
    expect(previousResultOf({ ...FINISHED, report: long }, false)?.report).toBe(
      "é".repeat(PREVIOUS_RESULT_MAX_CHARS),
    );
  });
});

describe("runPromptOf", () => {
  it("is the goal alone when there is no previous result", () => {
    expect(runPromptOf("Summarise my notes.", null)).toBe("Summarise my notes.");
  });

  it("is the goal, a blank line, then the labelled previous result with its time", () => {
    const at = new Date(2026, 5, 10, 8, 0, 0).getTime();
    const prompt = runPromptOf("Summarise my notes.", { report: "Prices fell.", at });
    expect(prompt).toBe(
      `Summarise my notes.\n\nResult of the previous run (${formatDateTime(at)}), for comparison only. Check again; do not assume it still holds:\nPrices fell.`,
    );
  });
});

describe("withoutPreviousResult", () => {
  it("gives the goal back from a run's prompt, without the previous result", () => {
    const prompt = runPromptOf("Summarise my notes.", { report: "Prices fell.", at: 1 });
    expect(withoutPreviousResult(prompt)).toBe("Summarise my notes.");
  });

  it("leaves a message with no previous result as it is", () => {
    expect(withoutPreviousResult("Summarise my notes.")).toBe("Summarise my notes.");
  });

  it("does not nest: the report of the last run is the only one a run carries", () => {
    const first = runPromptOf("Goal.", { report: "First report.", at: 1 });
    const second = runPromptOf("Goal.", { report: "Second report.", at: 2 });
    expect(withoutPreviousResult(second)).toBe("Goal.");
    expect(second).not.toContain("First report.");
    expect(first).toContain("First report.");
  });
});
