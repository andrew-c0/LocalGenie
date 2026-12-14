import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary, ComputeTarget } from "../types";
import { latestRunOf, leadersOf, newestRun, unfinishedNote } from "./benchmarkLanding";
import type { RunStatus } from "./benchmarkStatus";

interface RunPatch {
  id?: string;
  model?: string;
  compute?: ComputeTarget;
  suiteId?: string;
  suiteName?: string;
  status?: RunStatus;
  startedAt?: number;
  speed?: number;
  ttft?: number;
  ramGb?: number | null;
}

function run(patch: RunPatch = {}): BenchmarkRunSummary {
  const ramGb = patch.ramGb === undefined ? 4 : patch.ramGb;
  return {
    id: patch.id ?? "r",
    suiteId: patch.suiteId ?? "s1",
    suiteName: patch.suiteName ?? "Smoke",
    modelName: patch.model ?? "m1",
    modelKey: patch.model ?? "m1",
    compute: patch.compute ?? "npu",
    mode: "independent",
    warmupRuns: 1,
    repetitions: 3,
    status: patch.status ?? "completed",
    error: null,
    startedAt: patch.startedAt ?? 1000,
    finishedAt: null,
    config: RECORDED_CONFIG,
    metrics: {
      stepsCompleted: 3,
      stepsFailed: 0,
      stepsSkipped: 0,
      meanTtftMs: patch.ttft === undefined ? 100 : patch.ttft,
      meanTokensPerSec: patch.speed === undefined ? 20 : patch.speed,
      meanTotalMs: 1000,
      keywordPassed: 0,
      keywordChecked: 0,
      peakModelMemoryBytes: ramGb === null ? null : ramGb * 1024 ** 3,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
  };
}

function figureOf(latest: ReturnType<typeof latestRunOf>, metric: string) {
  const figure = latest?.figures.find((f) => f.metric === metric);
  if (!figure) throw new Error(`no figure for ${metric}`);
  return figure;
}

describe("newestRun", () => {
  it("picks the latest start time, and null for no runs", () => {
    expect(newestRun([])).toBeNull();
    const newest = newestRun([run({ id: "a", startedAt: 5 }), run({ id: "b", startedAt: 9 })]);
    expect(newest?.id).toBe("b");
  });
});

describe("latestRunOf", () => {
  it("is null with no runs", () => {
    expect(latestRunOf([])).toBeNull();
  });

  it("says first run when no earlier completed run of the same series exists", () => {
    const latest = latestRunOf([run({ id: "a", startedAt: 1, speed: 30 })]);
    expect(latest?.run.id).toBe("a");
    expect(figureOf(latest, "tokensPerSec")).toEqual({
      metric: "tokensPerSec",
      value: 30,
      change: { kind: "first" },
    });
  });

  it("compares with the previous completed run of the same model, compute and suite", () => {
    const latest = latestRunOf([
      run({ id: "old", startedAt: 1, speed: 10 }),
      run({ id: "other-model", startedAt: 2, model: "m2", speed: 1000 }),
      run({ id: "other-compute", startedAt: 3, compute: "gpu", speed: 1000 }),
      run({ id: "other-suite", startedAt: 4, suiteId: "s2", speed: 1000 }),
      run({ id: "new", startedAt: 5, speed: 15 }),
    ]);
    const speed = figureOf(latest, "tokensPerSec");
    expect(speed.value).toBe(15);
    expect(speed.change).toEqual({
      kind: "moved",
      up: true,
      good: true,
      amount: 50,
      unit: "percent",
    });
  });

  it("skips earlier runs that are not completed", () => {
    const latest = latestRunOf([
      run({ id: "failed", startedAt: 1, status: "failed", speed: 1 }),
      run({ id: "done", startedAt: 2, speed: 20 }),
      run({ id: "new", startedAt: 3, speed: 20 }),
    ]);
    expect(figureOf(latest, "tokensPerSec").change).toEqual({ kind: "none" });
  });

  it("reads a lower-is-better figure with its direction", () => {
    const latest = latestRunOf([
      run({ id: "old", startedAt: 1, ttft: 200 }),
      run({ id: "new", startedAt: 2, ttft: 100 }),
    ]);
    expect(figureOf(latest, "ttft").change).toEqual({
      kind: "moved",
      up: false,
      good: true,
      amount: 50,
      unit: "percent",
    });
  });

  it("looks past an earlier run that has no figure for the metric", () => {
    const latest = latestRunOf([
      run({ id: "old", startedAt: 1, speed: 10, ramGb: 2 }),
      run({ id: "no-ram", startedAt: 2, speed: 12, ramGb: null }),
      run({ id: "new", startedAt: 3, speed: 12, ramGb: 4 }),
    ]);
    expect(figureOf(latest, "ram").change).toEqual({
      kind: "moved",
      up: true,
      good: false,
      amount: 100,
      unit: "percent",
    });
  });

  it("gives no change and no figure text for a missing figure", () => {
    const latest = latestRunOf([run({ id: "new", startedAt: 3, ramGb: null })]);
    expect(figureOf(latest, "ram")).toEqual({ metric: "ram", value: null, change: null });
  });

  it("shows the figures of an unfinished latest run but no change", () => {
    const latest = latestRunOf([
      run({ id: "done", startedAt: 1, speed: 10 }),
      run({ id: "running", startedAt: 2, status: "running", speed: 40 }),
    ]);
    expect(latest?.run.id).toBe("running");
    expect(figureOf(latest, "tokensPerSec")).toEqual({
      metric: "tokensPerSec",
      value: 40,
      change: null,
    });
  });
});

describe("unfinishedNote", () => {
  it("is null for a completed run and says the state for the others", () => {
    expect(unfinishedNote("completed")).toBeNull();
    expect(unfinishedNote("running")).toMatch(/Still running/);
    expect(unfinishedNote("failed")).toMatch(/Failed/);
    expect(unfinishedNote("cancelled")).toMatch(/Cancelled/);
  });
});

describe("leadersOf", () => {
  it("gives no leaders below two model and compute pairs with figures", () => {
    expect(leadersOf([])).toEqual([]);
    // A failed run is not a pair with figures, so one completed pair is not enough.
    expect(
      leadersOf([run({ id: "a" }), run({ id: "b", compute: "gpu", status: "failed" })]),
    ).toEqual([]);
    // Two runs of one pair make one pair.
    expect(
      leadersOf([run({ id: "a", startedAt: 1 }), run({ id: "b", startedAt: 2, speed: 50 })]),
    ).toEqual([]);
  });

  it("picks fastest, quickest first token and lightest from the pairs", () => {
    const leaders = leadersOf([
      run({ id: "a", model: "fast", compute: "npu", speed: 50, ttft: 300, ramGb: 8 }),
      run({ id: "b", model: "quick", compute: "gpu", speed: 30, ttft: 90, ramGb: 6 }),
      run({ id: "c", model: "light", compute: "cpu", speed: 10, ttft: 400, ramGb: 2 }),
    ]);
    expect(leaders.map((l) => [l.metric, l.title, l.modelName, l.compute, l.value])).toEqual([
      ["tokensPerSec", "Fastest", "fast", "NPU", 50],
      ["ttft", "Quickest first token", "quick", "GPU", 90],
      ["ram", "Lightest", "light", "CPU", 2],
    ]);
  });

  it("uses the latest completed run of each pair, and ignores runs that did not complete", () => {
    const leaders = leadersOf([
      run({ id: "old", model: "a", startedAt: 1, speed: 99 }),
      run({ id: "new", model: "a", startedAt: 2, speed: 20 }),
      run({ id: "stopped", model: "a", startedAt: 3, status: "cancelled", speed: 500 }),
      run({ id: "b", model: "b", startedAt: 1, speed: 30 }),
    ]);
    const fastest = leaders.find((l) => l.metric === "tokensPerSec");
    expect(fastest?.modelName).toBe("b");
    expect(fastest?.value).toBe(30);
  });

  it("hides a tile when no pair has the figure", () => {
    const leaders = leadersOf([
      run({ id: "a", model: "a", ramGb: null }),
      run({ id: "b", model: "b", ramGb: null }),
    ]);
    expect(leaders.map((l) => l.metric)).toEqual(["tokensPerSec", "ttft"]);
  });

  it("keeps the newer run when two pairs tie", () => {
    const leaders = leadersOf([
      run({ id: "a", model: "a", startedAt: 1, speed: 25, suiteName: "Old suite" }),
      run({ id: "b", model: "b", startedAt: 5, speed: 25, suiteName: "New suite" }),
    ]);
    const fastest = leaders.find((l) => l.metric === "tokensPerSec");
    expect(fastest?.modelName).toBe("b");
    expect(fastest?.suiteName).toBe("New suite");
  });
});
