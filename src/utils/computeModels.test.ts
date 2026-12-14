import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary, ComputeTarget } from "../types";
import {
  computeModelChoices,
  computeTargetsOf,
  defaultComputeModel,
  pickedComputeModels,
} from "./computeModels";

function run(id: string, model: string, compute: ComputeTarget = "npu"): BenchmarkRunSummary {
  return {
    id,
    suiteId: "s1",
    suiteName: "Smoke",
    modelName: model,
    modelKey: model,
    compute,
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
      meanTtftMs: 100,
      meanTokensPerSec: 20,
      meanTotalMs: 1000,
      keywordPassed: 0,
      keywordChecked: 0,
      peakModelMemoryBytes: null,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
  };
}

describe("computeModelChoices", () => {
  it("lists each model by name with its compute targets and run count", () => {
    const choices = computeModelChoices([
      run("a", "Zeta", "gpu"),
      run("b", "Alpha", "npu"),
      run("c", "Alpha", "cpu"),
      run("d", "Alpha", "cpu"),
    ]);
    expect(choices).toEqual([
      { name: "Alpha", description: "CPU, NPU · 3 runs" },
      { name: "Zeta", description: "GPU · 1 run" },
    ]);
  });
});

describe("defaultComputeModel", () => {
  it("picks the model with runs on the most compute targets", () => {
    const runs = [
      run("a", "Solo", "npu"),
      run("b", "Solo", "npu"),
      run("c", "Wide", "cpu"),
      run("d", "Wide", "gpu"),
    ];
    expect(defaultComputeModel(runs)).toBe("Wide");
  });

  it("breaks a tie on compute targets by run count, then by name", () => {
    expect(
      defaultComputeModel([
        run("a", "Beta", "npu"),
        run("b", "Alpha", "npu"),
        run("c", "Beta", "npu"),
      ]),
    ).toBe("Beta");
    expect(defaultComputeModel([run("a", "Beta", "npu"), run("b", "Alpha", "npu")])).toBe("Alpha");
  });

  it("is undefined with no runs", () => {
    expect(defaultComputeModel([])).toBeUndefined();
  });
});

describe("pickedComputeModels", () => {
  const runs = [run("a", "Alpha", "npu"), run("b", "Beta", "gpu"), run("c", "Beta", "cpu")];

  it("keeps the picks that still have runs, in name order", () => {
    expect(pickedComputeModels(runs, ["Beta", "Alpha"])).toEqual(["Alpha", "Beta"]);
  });

  it("drops picks whose runs are gone", () => {
    expect(pickedComputeModels(runs, ["Gone", "Alpha"])).toEqual(["Alpha"]);
  });

  it("falls back to the default model when nothing is picked", () => {
    expect(pickedComputeModels(runs, [])).toEqual(["Beta"]);
  });

  it("falls back to the default model when every pick has lost its runs", () => {
    expect(pickedComputeModels(runs, ["Gone"])).toEqual(["Beta"]);
  });

  it("is empty when there are no runs", () => {
    expect(pickedComputeModels([], ["Alpha"])).toEqual([]);
  });
});

describe("computeTargetsOf", () => {
  it("lists the compute targets of the runs, upper case and sorted", () => {
    expect(
      computeTargetsOf([run("a", "m", "npu"), run("b", "m", "cpu"), run("c", "m", "npu")]),
    ).toEqual(["CPU", "NPU"]);
  });
});
