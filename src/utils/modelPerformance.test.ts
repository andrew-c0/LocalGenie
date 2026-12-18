import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary, ReplyStat } from "../types";
import {
  benchmarkFigure,
  chatFigure,
  firstTokenText,
  type PerformanceFigure,
  speedText,
} from "./modelPerformance";

const DAY = Date.UTC(2026, 11, 4);

function run(overrides: Partial<BenchmarkRunSummary> = {}): BenchmarkRunSummary {
  return {
    id: "run-1",
    suiteId: null,
    suiteName: "Suite",
    modelName: "org/model",
    modelKey: "org/model",
    compute: "npu",
    mode: "independent",
    warmupRuns: 0,
    repetitions: 1,
    status: "completed",
    error: null,
    startedAt: DAY,
    finishedAt: DAY + 1000,
    config: RECORDED_CONFIG,
    metrics: {
      stepsCompleted: 1,
      stepsFailed: 0,
      stepsSkipped: 0,
      meanTtftMs: 420,
      meanTokensPerSec: 12.34,
      meanTotalMs: 2000,
      keywordPassed: 0,
      keywordChecked: 0,
      peakModelMemoryBytes: null,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
    ...overrides,
  };
}

/** A stored reply's speed row: 20 tokens in 2 s (10 tokens/s), first token at 0.3 s, on the GPU. */
function replyStat(overrides: Partial<ReplyStat> = {}): ReplyStat {
  return {
    modelId: "org/model",
    isDispatch: false,
    createdAt: DAY,
    timeToFirstTokenMs: 300,
    totalTimeMs: 2000,
    tokenCount: 20,
    compute: "gpu",
    ...overrides,
  };
}

describe("benchmarkFigure", () => {
  it("reads the completed run of this model", () => {
    const figure = benchmarkFigure([run()], "org/model", "npu");
    expect(figure).toEqual({
      source: "benchmark",
      tokensPerSec: 12.34,
      firstTokenSeconds: 0.42,
      compute: "npu",
      measuredAt: DAY,
    });
  });

  it("never uses another model's run", () => {
    expect(benchmarkFigure([run({ modelKey: "org/other" })], "org/model", "npu")).toBeNull();
  });

  it("ignores runs that did not complete", () => {
    expect(benchmarkFigure([run({ status: "cancelled" })], "org/model", "npu")).toBeNull();
  });

  it("prefers a run on the compute target chosen in the header", () => {
    const runs = [
      run({ id: "newest-gpu", compute: "gpu", startedAt: DAY + 2000 }),
      run({ id: "older-npu", compute: "npu", startedAt: DAY }),
    ];
    expect(benchmarkFigure(runs, "org/model", "npu")?.compute).toBe("npu");
  });

  it("falls back to the newest run when none is on the header's target", () => {
    const runs = [
      run({ compute: "gpu", startedAt: DAY }),
      run({ compute: "cpu", startedAt: DAY + 5000 }),
    ];
    expect(benchmarkFigure(runs, "org/model", "npu")?.compute).toBe("cpu");
  });

  it("matches a model with a precision suffix to its settings key", () => {
    expect(
      benchmarkFigure([run({ modelKey: "org/model:W4A16" })], "org/model", undefined),
    ).not.toBeNull();
  });
});

describe("chatFigure", () => {
  it("reads the newest reply of this model", () => {
    const replies = [
      replyStat({ createdAt: DAY }),
      replyStat({ createdAt: DAY + 9000, compute: "npu" }),
    ];
    const figure = chatFigure(replies, "org/model");
    expect(figure?.source).toBe("chat");
    expect(figure?.tokensPerSec).toBe(10);
    expect(figure?.firstTokenSeconds).toBe(0.3);
    expect(figure?.compute).toBe("npu");
    expect(figure?.measuredAt).toBe(DAY + 9000);
  });

  it("matches the short name a chat reply may hold", () => {
    expect(chatFigure([replyStat({ modelId: "model" })], "org/model")).not.toBeNull();
  });

  it("ignores another model and Dispatch conversations", () => {
    expect(chatFigure([replyStat({ modelId: "org/other" })], "org/model")).toBeNull();
    expect(chatFigure([replyStat({ isDispatch: true })], "org/model")).toBeNull();
  });

  it("reads a dispatch reply as nothing even when it is newer than the chat replies", () => {
    const replies = [
      replyStat({ createdAt: DAY }),
      replyStat({ createdAt: DAY + 9000, isDispatch: true, compute: "npu" }),
    ];
    expect(chatFigure(replies, "org/model")?.measuredAt).toBe(DAY);
  });

  it("reads no first token time when the reply has none", () => {
    const figure = chatFigure([replyStat({ timeToFirstTokenMs: null })], "org/model");
    expect(figure?.firstTokenSeconds).toBeNull();
    expect(figure?.tokensPerSec).toBe(10);
  });

  it("gives null when there are no replies", () => {
    expect(chatFigure([], "org/model")).toBeNull();
  });
});

describe("speed and first token text", () => {
  const benchmark: PerformanceFigure = {
    source: "benchmark",
    tokensPerSec: 12.34,
    firstTokenSeconds: 0.42,
    compute: "npu",
    measuredAt: DAY,
  };

  it("shows the benchmark figure with its compute unit and date", () => {
    const text = speedText(benchmark, { state: "ready" });
    expect(text.value).toBe("12.3 tok/s");
    expect(text.sub.startsWith("NPU · Benchmark, ")).toBe(true);
    expect(text.needsBenchmark).toBe(false);
    expect(firstTokenText(benchmark, { state: "ready" }).value).toBe("0.42 s");
  });

  it("says not benchmarked, and offers the Benchmarks page, when there is no figure", () => {
    const text = speedText(null, { state: "ready" });
    expect(text.value).toBe("Not benchmarked");
    expect(text.needsBenchmark).toBe(true);
    expect(firstTokenText(null, { state: "ready" }).value).toBe("Not benchmarked");
  });

  it("says it is reading while the runs load, and shows the failure when they do not", () => {
    expect(speedText(null, { state: "reading" }).value).toBe("…");
    const failed = speedText(null, { state: "failed", message: "Database locked" });
    expect(failed.value).toBe("Unknown");
    expect(failed.sub).toBe("Database locked");
  });

  it("marks a chat figure as not from a benchmark", () => {
    const chat: PerformanceFigure = { ...benchmark, source: "chat" };
    expect(speedText(chat, { state: "ready" }).needsBenchmark).toBe(true);
    expect(speedText(chat, { state: "ready" }).sub).toContain("From chat");
  });

  it("says unknown when the figure has no first token time", () => {
    const noFirst: PerformanceFigure = { ...benchmark, firstTokenSeconds: null };
    expect(firstTokenText(noFirst, { state: "ready" }).value).toBe("Unknown");
  });
});
