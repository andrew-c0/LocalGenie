import type { BenchmarkRunSummary } from "../types";

/** The figures a benchmark run keeps, by the names the Compare page uses. */
export type CompareMetric = "ttft" | "tokensPerSec" | "totalMs" | "ram" | "keywords";

/** The run's figure for a metric, or null when the run has none. */
export function metricValue(run: BenchmarkRunSummary, metric: CompareMetric): number | null {
  const m = run.metrics;
  switch (metric) {
    case "ttft":
      return m.meanTtftMs;
    case "tokensPerSec":
      return m.meanTokensPerSec;
    case "totalMs":
      return m.meanTotalMs;
    case "ram":
      return m.peakModelMemoryBytes === null ? null : m.peakModelMemoryBytes / 1024 ** 3;
    case "keywords":
      return m.keywordChecked === 0 ? null : (100 * m.keywordPassed) / m.keywordChecked;
  }
}
