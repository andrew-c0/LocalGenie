import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary, ComputeTarget } from "../types";
import {
  buildScorecard,
  factorText,
  formatFigure,
  SCORECARD_MEASURES,
  spreadText,
} from "./scorecard";

interface RunPatch {
  model?: string;
  compute?: ComputeTarget;
  speed?: number;
  ttft?: number | null;
  totalMs?: number;
  ram?: number | null;
  passed?: number;
  checked?: number;
}

function run(id: string, patch: RunPatch): BenchmarkRunSummary {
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
    startedAt: 1000,
    finishedAt: null,
    config: RECORDED_CONFIG,
    metrics: {
      stepsCompleted: 3,
      stepsFailed: 0,
      stepsSkipped: 0,
      meanTtftMs: patch.ttft === undefined ? 100 : patch.ttft,
      meanTokensPerSec: patch.speed ?? 20,
      meanTotalMs: patch.totalMs ?? 1000,
      keywordPassed: patch.passed ?? 0,
      keywordChecked: patch.checked ?? 0,
      peakModelMemoryBytes: patch.ram === undefined ? 1024 ** 3 : patch.ram,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
  };
}

describe("buildScorecard rows", () => {
  it("sorts the fastest group first, then by name, with groups without speed last", () => {
    const scorecard = buildScorecard(
      [
        run("a", { model: "Beta", speed: 10 }),
        run("b", { model: "Alpha", speed: 10 }),
        run("c", { model: "Gamma", speed: 30 }),
        run("d", { model: "Zeta", speed: 5 }),
        run("e", { model: "Zeta", speed: 5 }),
      ],
      "model",
    );
    expect(scorecard.rows.map((r) => r.name)).toEqual(["Gamma", "Alpha", "Beta", "Zeta"]);
  });

  it("gives each group its mean, min, max and run count", () => {
    const scorecard = buildScorecard(
      [run("a", { speed: 10 }), run("b", { speed: 20 }), run("c", { speed: 30 })],
      "model",
    );
    const speed = scorecard.rows[0].cells.tokensPerSec;
    expect(speed).toMatchObject({ mean: 20, min: 10, max: 30, runs: 3 });
  });

  it("groups by compute target and lists the compute targets of a model", () => {
    const byModel = buildScorecard(
      [run("a", { compute: "npu" }), run("b", { compute: "gpu" }), run("c", { compute: "gpu" })],
      "model",
    );
    expect(byModel.rows).toHaveLength(1);
    expect(byModel.rows[0].detail).toBe("GPU, NPU · 3 runs");

    const byCompute = buildScorecard(
      [run("a", { compute: "npu" }), run("b", { compute: "gpu" })],
      "compute",
    );
    expect(byCompute.rows.map((r) => [r.name, r.detail])).toEqual([
      ["GPU", "1 run"],
      ["NPU", "1 run"],
    ]);
  });

  it("gives one compute row per model and compute, sorted by model then compute", () => {
    const scorecard = buildScorecard(
      [
        run("a", { model: "Beta", compute: "npu" }),
        run("b", { model: "Alpha", compute: "npu" }),
        run("c", { model: "Alpha", compute: "gpu", speed: 99 }),
        run("d", { model: "Alpha", compute: "gpu" }),
      ],
      "compute",
    );
    expect(scorecard.rows.map((r) => [r.name, r.detail])).toEqual([
      ["GPU", "Alpha · 2 runs"],
      ["NPU", "Alpha · 1 run"],
      ["NPU", "Beta · 1 run"],
    ]);
    expect(scorecard.rows[0].cells.tokensPerSec?.mean).toBe(59.5);
  });

  it("drops a measure that no group has a figure for, and keeps the others", () => {
    const scorecard = buildScorecard(
      [run("a", { ram: null }), run("b", { ram: null, model: "m2" })],
      "model",
    );
    expect(scorecard.measures).not.toContain("ram");
    expect(scorecard.measures).toContain("tokensPerSec");
  });

  it("turns a figure in the display unit: milliseconds for the first token, seconds for the total", () => {
    const scorecard = buildScorecard([run("a", { ttft: 312, totalMs: 1250 })], "model");
    expect(scorecard.rows[0].cells.ttft?.mean).toBe(312);
    expect(scorecard.rows[0].cells.totalMs?.mean).toBe(1.25);
  });

  it("converts RAM to GB and the keyword rate to a percentage", () => {
    const scorecard = buildScorecard(
      [run("a", { ram: 2 * 1024 ** 3, passed: 1, checked: 4 })],
      "model",
    );
    expect(scorecard.rows[0].cells.ram?.mean).toBe(2);
    expect(scorecard.rows[0].cells.keywords?.mean).toBe(25);
  });
});

describe("buildScorecard best, factors and bars", () => {
  it("marks a single group neither best nor with a factor, but still draws its bar", () => {
    const scorecard = buildScorecard([run("a", { speed: 12 })], "model");
    const cell = scorecard.rows[0].cells.tokensPerSec;
    expect(cell).toMatchObject({ isBest: false, factor: null, share: 1 });
  });

  it("marks the highest speed and the lowest first token as best, with factors on the others", () => {
    const scorecard = buildScorecard(
      [
        run("a", { model: "Fast", speed: 34, ttft: 100 }),
        run("b", { model: "Slow", speed: 10, ttft: 330 }),
      ],
      "model",
    );
    const [fast, slow] = scorecard.rows;
    expect(fast.cells.tokensPerSec).toMatchObject({ isBest: true, factor: null });
    expect(slow.cells.tokensPerSec).toMatchObject({ isBest: false, factor: "3.4× slower" });
    expect(fast.cells.ttft).toMatchObject({ isBest: true });
    expect(slow.cells.ttft?.factor).toBe("3.3× later");
  });

  it("marks every tied group as best", () => {
    const scorecard = buildScorecard(
      [
        run("a", { model: "A", speed: 20 }),
        run("b", { model: "B", speed: 20 }),
        run("c", { model: "C", speed: 5 }),
      ],
      "model",
    );
    const best = scorecard.rows.filter((r) => r.cells.tokensPerSec?.isBest).map((r) => r.name);
    expect(best).toEqual(["A", "B"]);
  });

  it("draws each bar against the column's largest value", () => {
    const scorecard = buildScorecard(
      [run("a", { model: "A", speed: 30 }), run("b", { model: "B", speed: 15 })],
      "model",
    );
    expect(scorecard.rows.map((r) => r.cells.tokensPerSec?.share)).toEqual([1, 0.5]);
  });

  it("reads the keyword rate as points below the best", () => {
    const scorecard = buildScorecard(
      [
        run("a", { model: "A", passed: 9, checked: 10 }),
        run("b", { model: "B", passed: 78, checked: 100 }),
      ],
      "model",
    );
    const b = scorecard.rows.find((r) => r.name === "B");
    expect(b?.cells.keywords?.factor).toBe("−12 pts");
  });

  it("guards zero values: no factor and no bar for a zero that would divide", () => {
    const scorecard = buildScorecard(
      [
        run("a", { model: "A", speed: 0, ttft: 0, ram: 0 }),
        run("b", { model: "B", speed: 10, ttft: 200, ram: 2 * 1024 ** 3 }),
      ],
      "model",
    );
    const a = scorecard.rows.find((r) => r.name === "A");
    const b = scorecard.rows.find((r) => r.name === "B");
    // Speed: B is best, A's factor would divide by zero.
    expect(a?.cells.tokensPerSec).toMatchObject({ isBest: false, factor: null, share: 0 });
    // First token: A's zero is the best, B's factor would divide by zero.
    expect(a?.cells.ttft).toMatchObject({ isBest: true });
    expect(b?.cells.ttft).toMatchObject({ isBest: false, factor: null });
    expect(a?.cells.ram).toMatchObject({ isBest: true, share: 0 });
  });
});

describe("factorText", () => {
  it("uses the direction of the measure", () => {
    expect(factorText(SCORECARD_MEASURES.tokensPerSec, 10, 34)).toBe("3.4× slower");
    expect(factorText(SCORECARD_MEASURES.totalMs, 1500, 1000)).toBe("1.5× longer");
    expect(factorText(SCORECARD_MEASURES.ram, 7, 2)).toBe("3.5× more");
  });

  it("is null when the ratio is not finite or positive", () => {
    expect(factorText(SCORECARD_MEASURES.tokensPerSec, 0, 10)).toBeNull();
    expect(factorText(SCORECARD_MEASURES.ram, 2, 0)).toBeNull();
  });
});

describe("spread and formatting", () => {
  it("gives the range only for a group with more than one run", () => {
    const scorecard = buildScorecard(
      [run("a", { speed: 10 }), run("b", { speed: 20 }), run("c", { speed: 15, model: "m2" })],
      "model",
    );
    const [first, second] = scorecard.rows;
    const info = SCORECARD_MEASURES.tokensPerSec;
    expect(first.cells.tokensPerSec && spreadText(info, first.cells.tokensPerSec)).toBe(
      "Range 10.0 tok/s to 20.0 tok/s over 2 runs",
    );
    expect(second.cells.tokensPerSec && spreadText(info, second.cells.tokensPerSec)).toBeNull();
  });

  it("formats percentages without a space and other units with one", () => {
    expect(formatFigure(SCORECARD_MEASURES.keywords, 83.3)).toBe("83.3%");
    expect(formatFigure(SCORECARD_MEASURES.ttft, 312.4)).toBe("312 ms");
  });

  it("names a single run in the singular", () => {
    const [row] = buildScorecard([run("a", {})], "model").rows;
    expect(row.detail).toBe("NPU · 1 run");
  });
});
