import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary } from "../types";
import { metricValue } from "./compare";

function run(
  id: string,
  patch: Partial<BenchmarkRunSummary> & {
    ttft?: number | null;
    passed?: number;
    checked?: number;
    ram?: number | null;
  },
): BenchmarkRunSummary {
  return {
    id,
    suiteId: "s1",
    suiteName: "Smoke",
    modelName: patch.modelName ?? "m1",
    modelKey: "m1",
    compute: patch.compute ?? "npu",
    mode: "independent",
    warmupRuns: 1,
    repetitions: 3,
    status: "completed",
    error: null,
    startedAt: patch.startedAt ?? 1000,
    finishedAt: null,
    config: RECORDED_CONFIG,
    metrics: {
      stepsCompleted: 3,
      stepsFailed: 0,
      stepsSkipped: 0,
      meanTtftMs: patch.ttft === undefined ? 100 : patch.ttft,
      meanTokensPerSec: 20,
      meanTotalMs: 1000,
      keywordPassed: patch.passed ?? 0,
      keywordChecked: patch.checked ?? 0,
      peakModelMemoryBytes: patch.ram === undefined ? 1024 ** 3 : patch.ram,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
  };
}

describe("metricValue", () => {
  it("reads each figure, converting RAM to GB and keywords to a percentage", () => {
    const r = run("a", { passed: 1, checked: 4, ram: 2 * 1024 ** 3 });
    expect(metricValue(r, "ttft")).toBe(100);
    expect(metricValue(r, "ram")).toBe(2);
    expect(metricValue(r, "keywords")).toBe(25);
  });

  it("has no keyword rate when no check was made", () => {
    expect(metricValue(run("a", {}), "keywords")).toBeNull();
  });
});
