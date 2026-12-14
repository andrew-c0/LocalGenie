import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary } from "../types";
import { buildHistory } from "./compareHistory";
import { buildHistorySvg } from "./historySvg";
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

function run(id: string, model: string, speed: number, startedAt = 1000): BenchmarkRunSummary {
  return {
    id,
    suiteId: "s1",
    suiteName: "Smoke",
    modelName: model,
    modelKey: model,
    compute: "npu",
    mode: "independent",
    warmupRuns: 1,
    repetitions: 3,
    status: "completed",
    error: null,
    startedAt,
    finishedAt: null,
    config: RECORDED_CONFIG,
    metrics: {
      stepsCompleted: 3,
      stepsFailed: 0,
      stepsSkipped: 0,
      meanTtftMs: 100,
      meanTokensPerSec: speed,
      meanTotalMs: 1000,
      keywordPassed: 0,
      keywordChecked: 0,
      peakModelMemoryBytes: 1024 ** 3,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
  };
}

describe("buildHistorySvg", () => {
  it("escapes model names so they cannot break the markup", () => {
    const history = buildHistory([run("a", "<img onload=1>&", 10)]);
    const { markup } = buildHistorySvg(history, palette);
    expect(markup).toContain("&lt;img onload=1&gt;&amp;");
    expect(markup).not.toContain("<img");
  });

  it("draws the change in the good or bad colour, with its words", () => {
    const history = buildHistory([run("a", "m1", 10, 1000), run("b", "m1", 12, 2000)]);
    const { markup } = buildHistorySvg(history, palette);
    expect(markup).toContain(">20% better</text>");
    expect(markup).toContain(`fill="${palette.good}">20% better`);
  });

  it("draws a sparkline line and a dot on the latest run", () => {
    const history = buildHistory([run("a", "m1", 10, 1000), run("b", "m1", 12, 2000)]);
    const { markup } = buildHistorySvg(history, palette);
    expect(markup).toContain(`stroke="${palette.brand}" stroke-width="2"`);
    expect(markup).toContain(`<circle cx=`);
  });

  it("draws one row per model and compute target, in the same order as the table", () => {
    const history = buildHistory([run("a", "Beta", 10), run("b", "Alpha", 12)]);
    const { markup, height } = buildHistorySvg(history, palette);
    expect(markup.indexOf("Alpha")).toBeLessThan(markup.indexOf("Beta"));
    expect(height).toBe(16 * 2 + 48 + 2 * 88);
  });

  it("sizes the image to the measures and rows", () => {
    const history = buildHistory([run("a", "m1", 10)]);
    const image = buildHistorySvg(history, palette);
    expect(image.width).toBe(2 * 16 + 260 + history.measures.length * 208);
    expect(image.markup.startsWith("<svg ")).toBe(true);
  });
});
