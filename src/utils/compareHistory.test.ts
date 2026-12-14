import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary, ComputeTarget } from "../types";
import {
  buildHistory,
  changeOf,
  changeText,
  changeTone,
  historyRowDetail,
  historyTooltip,
  sparklineGeometry,
} from "./compareHistory";
import { SCORECARD_MEASURES } from "./scorecard";

interface RunPatch {
  model?: string;
  compute?: ComputeTarget;
  startedAt?: number;
  speed?: number;
  ttft?: number;
  passed?: number;
  checked?: number;
}

function run(id: string, patch: RunPatch = {}): BenchmarkRunSummary {
  return {
    id,
    suiteId: "s1",
    suiteName: "Smoke",
    modelName: patch.model ?? "m1",
    modelKey: patch.model ?? "m1",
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
      meanTtftMs: patch.ttft ?? 100,
      meanTokensPerSec: patch.speed ?? 20,
      meanTotalMs: 1000,
      keywordPassed: patch.passed ?? 0,
      keywordChecked: patch.checked ?? 0,
      peakModelMemoryBytes: 1024 ** 3,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
  };
}

const SPEED = SCORECARD_MEASURES.tokensPerSec;
const TTFT = SCORECARD_MEASURES.ttft;
const KEYWORDS = SCORECARD_MEASURES.keywords;

describe("buildHistory rows", () => {
  it("makes one row per model and compute target, so targets are never mixed", () => {
    const history = buildHistory([
      run("a", { compute: "npu" }),
      run("b", { compute: "gpu" }),
      run("c", { compute: "npu" }),
    ]);
    expect(history.rows.map((r) => [r.name, r.compute, r.runCount])).toEqual([
      ["m1", "GPU", 1],
      ["m1", "NPU", 2],
    ]);
  });

  it("sorts by model name, then compute target", () => {
    const history = buildHistory([
      run("a", { model: "Beta", compute: "cpu" }),
      run("b", { model: "Alpha", compute: "npu" }),
      run("c", { model: "Alpha", compute: "cpu" }),
    ]);
    expect(history.rows.map((r) => `${r.name} ${r.compute}`)).toEqual([
      "Alpha CPU",
      "Alpha NPU",
      "Beta CPU",
    ]);
  });

  it("keeps only the measures that have a figure somewhere", () => {
    const history = buildHistory([run("a", { speed: 10, passed: 0, checked: 0 })]);
    expect(history.measures).toEqual(["tokensPerSec", "ttft", "totalMs", "ram"]);
  });

  it("orders each row's runs by start time, whatever the input order", () => {
    const history = buildHistory([
      run("late", { startedAt: 3000, speed: 30 }),
      run("early", { startedAt: 1000, speed: 10 }),
      run("middle", { startedAt: 2000, speed: 20 }),
    ]);
    const cell = history.rows[0].cells.tokensPerSec;
    expect(cell?.points.map((p) => p.runId)).toEqual(["early", "middle", "late"]);
    expect(cell?.latest).toBe(30);
  });

  it("uses the display unit: seconds for the total time", () => {
    const history = buildHistory([run("a")]);
    expect(history.rows[0].cells.totalMs?.latest).toBe(1);
  });
});

describe("changeOf", () => {
  it("reads a bigger speed as better and gives the percentage", () => {
    expect(changeOf(SPEED, 20, 25)).toEqual({
      kind: "moved",
      up: true,
      good: true,
      amount: 25,
      unit: "percent",
    });
    expect(changeText(changeOf(SPEED, 20, 25))).toBe("25% better");
  });

  it("reads a smaller first token as better, with the arrow still pointing down", () => {
    const change = changeOf(TTFT, 200, 150);
    expect(change).toMatchObject({ kind: "moved", up: false, good: true, amount: 25 });
    expect(changeText(change)).toBe("25% better");
  });

  it("reads a bigger first token as worse", () => {
    expect(changeText(changeOf(TTFT, 100, 118))).toBe("18% worse");
    expect(changeTone(changeOf(TTFT, 100, 118))).toBe("bad");
  });

  it("reads a change under one percent as no change", () => {
    expect(changeOf(SPEED, 100, 100.5)).toEqual({ kind: "none" });
    expect(changeText(changeOf(SPEED, 100, 100.5))).toBe("No change");
  });

  it("gives the keyword rate in points", () => {
    const change = changeOf(KEYWORDS, 50, 55);
    expect(change).toMatchObject({ up: true, good: true, amount: 5, unit: "points" });
    expect(changeText(change)).toBe("5 pts better");
    expect(changeText(changeOf(KEYWORDS, 60, 55))).toBe("5 pts worse");
  });

  it("does not show a change under one point of the keyword rate as a move", () => {
    expect(changeText(changeOf(KEYWORDS, 50, 50.4))).toBe("No change");
  });

  it("guards a zero previous figure: no percentage, and no change for zero to zero", () => {
    expect(changeText(changeOf(SPEED, 0, 12))).toBe("Was 0");
    expect(changeText(changeOf(SPEED, 0, 0))).toBe("No change");
  });
});

describe("buildHistory changes", () => {
  it("compares the latest run with the one before it that has a figure", () => {
    const history = buildHistory([
      run("a", { startedAt: 1000, speed: 10 }),
      run("b", { startedAt: 2000, speed: 20 }),
      run("c", { startedAt: 3000, speed: 22 }),
    ]);
    expect(changeText(history.rows[0].cells.tokensPerSec?.change ?? { kind: "none" })).toBe(
      "10% better",
    );
  });

  it("reads a single figure as the first run", () => {
    const history = buildHistory([run("a", { speed: 10 })]);
    expect(history.rows[0].cells.tokensPerSec?.change).toEqual({ kind: "first" });
    expect(changeText({ kind: "first" })).toBe("First run");
  });
});

describe("sparklineGeometry", () => {
  it("draws nothing for no runs", () => {
    expect(sparklineGeometry([], 100)).toEqual({ points: [], path: "" });
  });

  it("draws only the dot, in the middle, for one run", () => {
    const geometry = sparklineGeometry([5], 100, 28);
    expect(geometry.points).toEqual([{ x: 50, y: 14 }]);
    expect(geometry.path).toBe("");
  });

  it("spaces the runs evenly from left to right, oldest first", () => {
    const { points } = sparklineGeometry([1, 2, 3, 4], 100, 28);
    expect(points.map((p) => Math.round(p.x))).toEqual([4, 35, 65, 96]);
  });

  it("puts a larger value higher", () => {
    const { points } = sparklineGeometry([10, 20], 100, 28);
    expect(points[1].y).toBeLessThan(points[0].y);
  });

  it("keeps a flat series in the middle", () => {
    const { points } = sparklineGeometry([7, 7, 7], 100, 28);
    expect(new Set(points.map((p) => p.y)).size).toBe(1);
    expect(points[0].y).toBeCloseTo(14);
  });

  it("gives a near-flat series a floor, so noise looks flat", () => {
    // 100 and 101 are 1% apart: the band is a tenth of the mean (10), so the 1 gap is about 2px of 20px.
    const { points } = sparklineGeometry([100, 101], 100, 28);
    expect(Math.abs(points[1].y - points[0].y)).toBeLessThan(2.5);
  });

  it("draws a flat series at zero without dividing by zero", () => {
    const { points } = sparklineGeometry([0, 0], 100, 28);
    expect(points.every((p) => Number.isFinite(p.y))).toBe(true);
  });

  it("builds a line through the points", () => {
    const { path } = sparklineGeometry([1, 2], 100, 28);
    expect(path.startsWith("M")).toBe(true);
    expect(path).toContain(" L");
  });
});

describe("historyTooltip", () => {
  it("lists every run when there are ten or fewer", () => {
    const history = buildHistory([
      run("a", { startedAt: 1000, speed: 10 }),
      run("b", { startedAt: 2000, speed: 12 }),
    ]);
    const cell = history.rows[0].cells.tokensPerSec;
    if (!cell) throw new Error("expected a speed cell");
    const tip = historyTooltip(cell, SPEED);
    expect(tip.heading).toBe("2 runs");
    expect(tip.lines.map((l) => l.runId)).toEqual(["a", "b"]);
    expect(tip.lines[1].text).toContain("12.0 tok/s");
  });

  it("caps the list at the last ten runs", () => {
    const runs = Array.from({ length: 12 }, (_, i) =>
      run(`r${i}`, { startedAt: 1000 + i, speed: i }),
    );
    const cell = buildHistory(runs).rows[0].cells.tokensPerSec;
    if (!cell) throw new Error("expected a speed cell");
    const tip = historyTooltip(cell, SPEED);
    expect(tip.heading).toBe("Last 10 of 12 runs");
    expect(tip.lines).toHaveLength(10);
    expect(tip.lines[0].runId).toBe("r2");
    expect(tip.lines[9].runId).toBe("r11");
  });
});

describe("historyRowDetail", () => {
  it("gives the compute target and the run count", () => {
    const history = buildHistory([run("a"), run("b")]);
    expect(historyRowDetail(history.rows[0])).toBe("NPU · 2 runs");
  });
});
