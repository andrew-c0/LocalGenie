import { describe, expect, it } from "vitest";
import { RECORDED_CONFIG } from "../test/benchmarkFixtures";
import type { BenchmarkRunSummary } from "../types";
import { buildScorecard } from "./scorecard";
import { buildScorecardSvg } from "./scorecardSvg";
import { escapeXml, type ImagePalette } from "./svgMarkup";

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

function run(model: string, speed: number, ttft = 100): BenchmarkRunSummary {
  return {
    id: `${model}-${speed}`,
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
    startedAt: 1000,
    finishedAt: null,
    config: RECORDED_CONFIG,
    metrics: {
      stepsCompleted: 3,
      stepsFailed: 0,
      stepsSkipped: 0,
      meanTtftMs: ttft,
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

describe("escapeXml", () => {
  it("escapes markup characters in names", () => {
    expect(escapeXml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&apos;");
  });
});

describe("buildScorecardSvg", () => {
  it("escapes model names so they cannot break the markup", () => {
    const scorecard = buildScorecard([run("<img onload=1>&", 10)], "model");
    const { markup } = buildScorecardSvg(scorecard, "Model", palette);
    expect(markup).toContain("&lt;img onload=1&gt;&amp;");
    expect(markup).not.toContain("<img");
  });

  it("tags the best of several groups and gives the others a factor", () => {
    const scorecard = buildScorecard([run("Fast", 30, 100), run("Slow", 10, 300)], "model");
    const { markup } = buildScorecardSvg(scorecard, "Model", palette);
    // Fast leads speed and first token; total time and RAM are equal, so both groups are Best there.
    expect(markup.split(">Best<").length - 1).toBe(6);
    expect(markup).toContain("3.0× slower");
    expect(markup).toContain(`fill="${palette.brand}"`);
    expect(markup).toContain(`fill="${palette.neutral}"`);
  });

  it("shows neither Best nor a factor for a single group", () => {
    const scorecard = buildScorecard([run("Only", 12)], "model");
    const { markup } = buildScorecardSvg(scorecard, "Model", palette);
    expect(markup).not.toContain(">Best<");
    expect(markup).not.toContain("×");
  });

  it("sizes the image from the columns and rows, and declares the size on the root", () => {
    const scorecard = buildScorecard([run("A", 10), run("B", 20)], "model");
    const image = buildScorecardSvg(scorecard, "Model", palette);
    // Two rows of 64, a header of 48, 16 padding each side; one measure column of 176 beside a 260 name column.
    expect(image.height).toBe(32 + 48 + 2 * 64);
    expect(image.width).toBe(32 + 260 + scorecard.measures.length * 176);
    expect(
      image.markup.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${image.width}"`),
    ).toBe(true);
  });

  it("uses the palette for the font and text colours", () => {
    const scorecard = buildScorecard([run("A", 10)], "model");
    const { markup } = buildScorecardSvg(scorecard, "Model", palette);
    expect(markup).toContain(`font-family="Segoe UI, sans-serif"`);
    expect(markup).toContain(`fill="${palette.text}"`);
  });
});
