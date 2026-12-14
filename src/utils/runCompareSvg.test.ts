import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG, UNRECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary } from "../types";
import { buildRunCompare } from "./runCompare";
import { buildRunCompareSvg } from "./runCompareSvg";
import type { ImagePalette } from "./svgMarkup";

const palette: ImagePalette = {
  text: "#111111",
  muted: "#222222",
  rule: "#333333",
  brand: "#0000aa",
  neutral: "#444444",
  good: "#006600",
  bad: "#990000",
  font: "Segoe UI, sans-serif",
};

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
    startedAt: Date.UTC(2026, 11, 14, 10, 0),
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

describe("buildRunCompareSvg", () => {
  it("escapes model names and settings so they cannot break the markup", () => {
    const data = buildRunCompare([
      run("a", { modelName: "<img onload=1>&", startedAt: 1 }),
      run("b", { modelName: "Plain", startedAt: 2 }),
    ]);
    const { markup } = buildRunCompareSvg(data, false, palette);
    expect(markup).toContain("&lt;img onload=1&gt;&amp;");
    expect(markup).not.toContain("<img");
  });

  it("draws the results and the settings sections", () => {
    const data = buildRunCompare([run("a", { startedAt: 1 }), run("b", { startedAt: 2 })]);
    const { markup } = buildRunCompareSvg(data, false, palette);
    expect(markup).toContain(">Results<");
    expect(markup).toContain(">Settings<");
    expect(markup).toContain(">No settings differ.<");
  });

  it("draws only the differing settings unless every setting is asked for", () => {
    const data = buildRunCompare([
      run("a", { startedAt: 1, config: { ...RECORDED_CONFIG, nctx: 4096 } }),
      run("b", { startedAt: 2, config: { ...RECORDED_CONFIG, nctx: 8192 } }),
    ]);
    const differing = buildRunCompareSvg(data, false, palette).markup;
    expect(differing).toContain(">Context size<");
    expect(differing).not.toContain(">Top P<");
    expect(differing).toContain(">Differs<");
    const all = buildRunCompareSvg(data, true, palette).markup;
    expect(all).toContain(">Top P<");
  });

  it("notes the runs saved without their settings", () => {
    const data = buildRunCompare([
      run("a", { startedAt: 1, config: UNRECORDED_CONFIG }),
      run("b", { startedAt: 2 }),
    ]);
    const { markup } = buildRunCompareSvg(data, true, palette);
    expect(markup).toContain(">Not recorded<");
    expect(markup).toContain("Not recorded values are not compared.");
  });

  it("sizes the image from the run columns and the rows drawn", () => {
    const two = buildRunCompareSvg(
      buildRunCompare([run("a", { startedAt: 1 }), run("b", { startedAt: 2 })]),
      false,
      palette,
    );
    const three = buildRunCompareSvg(
      buildRunCompare([
        run("a", { startedAt: 1 }),
        run("b", { startedAt: 2 }),
        run("c", { startedAt: 3 }),
      ]),
      false,
      palette,
    );
    expect(three.width - two.width).toBe(200);
    expect(
      two.markup.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${two.width}"`),
    ).toBe(true);
  });
});
