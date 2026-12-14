import { describe, expect, it } from "vitest";
import { stepOutcomeOf } from "./benchmarkStatus";

describe("stepOutcomeOf", () => {
  it("reports a skipped or failed step before its keyword result", () => {
    expect(stepOutcomeOf({ state: "skipped", passed: null })).toBe("skipped");
    expect(stepOutcomeOf({ state: "failed", passed: true })).toBe("failed");
  });

  it("reports the keyword result of a completed step", () => {
    expect(stepOutcomeOf({ state: "completed", passed: true })).toBe("passed");
    expect(stepOutcomeOf({ state: "completed", passed: false })).toBe("missed");
    expect(stepOutcomeOf({ state: "completed", passed: null })).toBe("noKeywords");
  });

  it("reports a started step without a result as running", () => {
    expect(stepOutcomeOf({ state: "started", passed: null })).toBe("running");
  });
});
