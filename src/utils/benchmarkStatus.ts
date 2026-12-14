import type { BenchmarkProgressEvent, BenchmarkRunSummary } from "../types";

export type RunStatus = BenchmarkRunSummary["status"];

/** The words for each run status, as the Runs table and the run details show them. */
export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  running: "Running",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

/** What one step came to, as the run page shows it. */
export type StepOutcome = "passed" | "missed" | "noKeywords" | "running" | "failed" | "skipped";

export const STEP_OUTCOME_LABEL: Record<StepOutcome, string> = {
  passed: "Passed",
  missed: "Missed",
  noKeywords: "No keywords",
  running: "Running",
  failed: "Failed",
  skipped: "Skipped",
};

/** The outcome of a step from its progress event: skipped and failed first, then the keyword result. */
export function stepOutcomeOf(step: Pick<BenchmarkProgressEvent, "state" | "passed">): StepOutcome {
  if (step.state === "skipped") return "skipped";
  if (step.state === "failed") return "failed";
  if (step.passed === null) return step.state === "started" ? "running" : "noKeywords";
  return step.passed ? "passed" : "missed";
}
