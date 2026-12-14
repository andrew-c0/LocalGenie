import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG, UNRECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary } from "../types";
import {
  buildRunCompare,
  MIN_RUNS_TO_COMPARE,
  RUN_COLUMN_LIMIT,
  runColumnsNote,
  settingRows,
  visibleSettingRows,
} from "./runCompare";

const HOUR = 3_600_000;

function run(id: string, patch: Partial<BenchmarkRunSummary> = {}): BenchmarkRunSummary {
  return {
    id,
    suiteId: "s1",
    suiteName: "Smoke",
    modelName: "Qwen",
    modelKey: "Qwen",
    compute: "npu",
    mode: "independent",
    warmupRuns: 1,
    repetitions: 3,
    status: "completed",
    error: null,
    startedAt: 1_000 * HOUR,
    finishedAt: null,
    metrics: {
      stepsCompleted: 3,
      stepsFailed: 0,
      stepsSkipped: 0,
      meanTtftMs: 100,
      meanTokensPerSec: 20,
      meanTotalMs: 1000,
      keywordPassed: 0,
      keywordChecked: 0,
      peakModelMemoryBytes: 1024 ** 3,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
    config: RECORDED_CONFIG,
    ...patch,
  };
}

function setting(runs: BenchmarkRunSummary[], key: string) {
  const row = settingRows(runs).find((r) => r.key === key);
  if (!row) throw new Error(`no setting ${key}`);
  return row;
}

describe("buildRunCompare: which runs become columns", () => {
  it("orders the ticked runs oldest first", () => {
    const data = buildRunCompare([run("late", { startedAt: 3 }), run("early", { startedAt: 1 })]);
    expect(data.runs.map((r) => r.id)).toEqual(["early", "late"]);
    expect(data.tickedCount).toBe(2);
  });

  it("keeps the newest runs when more than the limit are ticked", () => {
    const ticked = Array.from({ length: RUN_COLUMN_LIMIT + 2 }, (_, i) =>
      run(`r${i}`, { startedAt: i + 1 }),
    );
    const data = buildRunCompare(ticked);
    expect(data.runs).toHaveLength(RUN_COLUMN_LIMIT);
    expect(data.runs[0].id).toBe("r2");
    expect(data.runs[RUN_COLUMN_LIMIT - 1].id).toBe(`r${RUN_COLUMN_LIMIT + 1}`);
    expect(data.tickedCount).toBe(RUN_COLUMN_LIMIT + 2);
  });

  it("reports a single ticked run, which is below the comparison minimum", () => {
    const data = buildRunCompare([run("only")]);
    expect(data.runs).toHaveLength(1);
    expect(data.runs.length).toBeLessThan(MIN_RUNS_TO_COMPARE);
  });
});

describe("runColumnsNote", () => {
  it("says how many runs are ticked, and when only the newest are drawn", () => {
    expect(runColumnsNote(0)).toBe("No runs ticked.");
    expect(runColumnsNote(1)).toBe("1 run ticked.");
    expect(runColumnsNote(RUN_COLUMN_LIMIT)).toBe(`${RUN_COLUMN_LIMIT} runs ticked, oldest first.`);
    expect(runColumnsNote(RUN_COLUMN_LIMIT + 1)).toBe(
      `${RUN_COLUMN_LIMIT + 1} runs ticked. Showing the newest ${RUN_COLUMN_LIMIT}, oldest first.`,
    );
  });
});

describe("settingRows: which settings differ", () => {
  it("marks a setting differing when two recorded runs have different values", () => {
    const runs = [
      run("a", { config: { ...RECORDED_CONFIG, nctx: 4096 } }),
      run("b", { config: { ...RECORDED_CONFIG, nctx: 8192 } }),
    ];
    const nctx = setting(runs, "nctx");
    expect(nctx.differs).toBe(true);
    expect(nctx.values.map((v) => (v.kind === "value" ? v.text : v.kind))).toEqual([
      "4096",
      "8192",
    ]);
    expect(setting(runs, "precision").differs).toBe(false);
  });

  it("treats a recorded default against a set value as a difference", () => {
    const runs = [
      run("a", { config: { ...RECORDED_CONFIG, ngl: null } }),
      run("b", { config: { ...RECORDED_CONFIG, ngl: 99 } }),
    ];
    const ngl = setting(runs, "ngl");
    expect(ngl.differs).toBe(true);
    expect(ngl.values[0]).toEqual({ kind: "value", text: "Default", key: "null" });
  });

  it("does not count a Not recorded run against a known value", () => {
    const runs = [
      run("old", { config: UNRECORDED_CONFIG }),
      run("new", { config: { ...RECORDED_CONFIG, precision: "int4" } }),
    ];
    const precision = setting(runs, "precision");
    expect(precision.differs).toBe(false);
    expect(precision.values[0]).toEqual({ kind: "unrecorded" });
  });

  it("shows Not recorded for the listed settings and dashes for the rest of an unrecorded run", () => {
    const runs = [run("old", { config: UNRECORDED_CONFIG })];
    expect(setting(runs, "specNMax").values[0]).toEqual({ kind: "unrecorded" });
    expect(setting(runs, "geniexVersion").values[0]).toEqual({ kind: "unrecorded" });
    expect(setting(runs, "temperature").values[0]).toEqual({
      kind: "value",
      text: "—",
      key: "null",
    });
  });

  it("shows Off for speculative decoding when it is recorded as null", () => {
    const runs = [run("a")];
    expect(setting(runs, "specType").values[0]).toEqual({
      kind: "value",
      text: "Off",
      key: "null",
    });
  });

  it("compares the model and the run mode, and names the model in the row", () => {
    const runs = [
      run("a", { modelName: "Qwen" }),
      run("b", { modelName: "Llama", mode: "conversation" }),
    ];
    expect(setting(runs, "model").differs).toBe(true);
    expect(setting(runs, "mode").values.map((v) => (v.kind === "value" ? v.text : ""))).toEqual([
      "Independent",
      "Conversation",
    ]);
  });

  it("reads the power source and the memory in readable units", () => {
    const runs = [
      run("a", {
        config: { ...RECORDED_CONFIG, onBattery: true, totalMemoryBytes: 16 * 1024 ** 3 },
      }),
      run("b", {
        config: { ...RECORDED_CONFIG, onBattery: false, totalMemoryBytes: 16 * 1024 ** 3 },
      }),
    ];
    const power = setting(runs, "powerSource");
    expect(power.differs).toBe(true);
    expect(power.values.map((v) => (v.kind === "value" ? v.text : ""))).toEqual([
      "On battery",
      "Plugged in",
    ]);
    const memory = setting(runs, "totalMemory");
    expect(memory.differs).toBe(false);
    expect(memory.values[0]).toEqual({
      kind: "value",
      text: "16.0 GB",
      key: String(16 * 1024 ** 3),
    });
  });

  it("finds no difference when the shown runs were made with the same settings", () => {
    const rows = settingRows([run("a"), run("b")]);
    expect(rows.some((row) => row.differs)).toBe(false);
  });
});

describe("visibleSettingRows", () => {
  it("shows only the differing settings unless every setting is asked for", () => {
    const rows = settingRows([
      run("a", { config: { ...RECORDED_CONFIG, nctx: 4096 } }),
      run("b", { config: { ...RECORDED_CONFIG, nctx: 8192 } }),
    ]);
    const differing = visibleSettingRows(rows, false).map((row) => row.key);
    expect(differing).toEqual(["nctx"]);
    expect(visibleSettingRows(rows, true)).toHaveLength(rows.length);
  });
});

describe("buildRunCompare: results and notes", () => {
  it("compares each run's figures with the others, with Best and a factor", () => {
    const data = buildRunCompare([
      run("fast", { startedAt: 1, metrics: { ...run("x").metrics, meanTokensPerSec: 30 } }),
      run("slow", { startedAt: 2, metrics: { ...run("x").metrics, meanTokensPerSec: 10 } }),
    ]);
    const [fast, slow] = data.results;
    expect(fast.cells.tokensPerSec?.isBest).toBe(true);
    expect(slow.cells.tokensPerSec?.isBest).toBe(false);
    expect(slow.cells.tokensPerSec?.factor).toBe("3.0× slower");
  });

  it("keeps the results in the same order as the runs", () => {
    const data = buildRunCompare([run("b", { startedAt: 2 }), run("a", { startedAt: 1 })]);
    expect(data.results.map((row) => row.key)).toEqual(["a", "b"]);
  });

  it("counts the shown runs that were saved without their settings", () => {
    const data = buildRunCompare([
      run("old", { startedAt: 1, config: UNRECORDED_CONFIG }),
      run("new", { startedAt: 2 }),
    ]);
    expect(data.unrecordedCount).toBe(1);
  });
});
