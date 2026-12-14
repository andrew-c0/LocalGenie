import type { BenchmarkRunSummary } from "../types";
import type { RunStatus } from "./benchmarkStatus";
import { type CompareMetric, metricValue } from "./compare";
import { changeOf, type HistoryChange } from "./compareHistory";
import { SCORECARD_MEASURES } from "./scorecard";

/** The three figures the landing shows, in display order. */
export const LANDING_METRICS = ["tokensPerSec", "ttft", "ram"] as const;
export type LandingMetric = (typeof LANDING_METRICS)[number];

/** Leaders need at least this many model and compute pairs with a figure, or there is nothing to lead. */
const MIN_PAIRS_FOR_LEADERS = 2;

/** A run's figure in the unit shown, or null when the run has none for the metric. */
function displayFigure(run: BenchmarkRunSummary, metric: CompareMetric): number | null {
  const stored = metricValue(run, metric);
  return stored === null ? null : SCORECARD_MEASURES[metric].toDisplay(stored);
}

/** Two runs are the same series when they share the model, the compute target and the suite. */
export function isSameSeries(a: BenchmarkRunSummary, b: BenchmarkRunSummary): boolean {
  if (a.modelName !== b.modelName) return false;
  if (a.compute.toUpperCase() !== b.compute.toUpperCase()) return false;
  if (a.suiteId !== null && b.suiteId !== null) return a.suiteId === b.suiteId;
  return a.suiteName === b.suiteName;
}

/** The newest run by start time, or null when there are none. */
export function newestRun(runs: readonly BenchmarkRunSummary[]): BenchmarkRunSummary | null {
  let newest: BenchmarkRunSummary | null = null;
  for (const run of runs) {
    if (newest === null || run.startedAt > newest.startedAt) newest = run;
  }
  return newest;
}

/**
 * The figure of the newest completed run of the same series, started before `run`, that has a figure for
 * the metric. Null when no such run exists.
 */
function previousFigure(
  runs: readonly BenchmarkRunSummary[],
  run: BenchmarkRunSummary,
  metric: CompareMetric,
): number | null {
  let previous: number | null = null;
  let previousAt = Number.NEGATIVE_INFINITY;
  for (const other of runs) {
    if (other.id === run.id || other.status !== "completed") continue;
    if (other.startedAt >= run.startedAt || other.startedAt <= previousAt) continue;
    if (!isSameSeries(other, run)) continue;
    const value = displayFigure(other, metric);
    if (value === null) continue;
    previous = value;
    previousAt = other.startedAt;
  }
  return previous;
}

/** One figure of the latest run. */
export interface LatestRunFigure {
  metric: LandingMetric;
  /** The figure in the unit shown, or null when the run has none. */
  value: number | null;
  /**
   * The change against the previous completed run of the same series ("First run" when there is none).
   * Null when no change is shown: the run is not completed, or it has no figure.
   */
  change: HistoryChange | null;
}

export interface LatestRun {
  run: BenchmarkRunSummary;
  /** One entry per landing metric, in display order. */
  figures: LatestRunFigure[];
}

/** The newest run and its three figures, each with its change when the run is completed. */
export function latestRunOf(runs: readonly BenchmarkRunSummary[]): LatestRun | null {
  const run = newestRun(runs);
  if (run === null) return null;
  const completed = run.status === "completed";

  const figures = LANDING_METRICS.map((metric): LatestRunFigure => {
    const value = displayFigure(run, metric);
    if (!completed || value === null) return { metric, value, change: null };
    const previous = previousFigure(runs, run, metric);
    const change: HistoryChange =
      previous === null ? { kind: "first" } : changeOf(SCORECARD_MEASURES[metric], previous, value);
    return { metric, value, change };
  });
  return { run, figures };
}

/**
 * Words for a latest run that did not finish: what it says, and that no comparison is shown. Null for a
 * completed run.
 */
export function unfinishedNote(status: RunStatus): string | null {
  switch (status) {
    case "completed":
      return null;
    case "running":
      return "Still running. The figures so far, with no comparison yet.";
    case "failed":
      return "Failed. The figures recorded before it stopped, with no comparison.";
    case "cancelled":
      return "Cancelled. The figures recorded before it stopped, with no comparison.";
  }
}

export const LEADER_TITLE: Record<LandingMetric, string> = {
  tokensPerSec: "Fastest",
  ttft: "Quickest first token",
  ram: "Lightest",
};

/** The best model and compute pair for one metric, and the run its figure came from. */
export interface Leader {
  metric: LandingMetric;
  title: string;
  modelName: string;
  /** Upper case, for example "NPU". */
  compute: string;
  /** The figure in the unit shown. */
  value: number;
  suiteName: string;
  startedAt: number;
}

/** One model and compute pair: its latest completed run with a figure, for each metric. */
interface PairFigures {
  modelName: string;
  compute: string;
  latest: Partial<Record<LandingMetric, { value: number; run: BenchmarkRunSummary }>>;
}

/** Whether a figure beats another: better for the metric, or equal and started later. */
function beats(
  candidate: { value: number; run: BenchmarkRunSummary },
  current: { value: number; run: BenchmarkRunSummary },
  higherIsBetter: boolean,
): boolean {
  if (candidate.value !== current.value) {
    return higherIsBetter ? candidate.value > current.value : candidate.value < current.value;
  }
  return candidate.run.startedAt > current.run.startedAt;
}

/**
 * The leaders of the landing: for each metric, the model and compute pair that is best on it, from each
 * pair's latest completed run. Empty when fewer than two pairs have a figure, since a leader needs something
 * to lead. A metric with no figure in any pair has no leader and no tile.
 */
export function leadersOf(runs: readonly BenchmarkRunSummary[]): Leader[] {
  const pairs = new Map<string, PairFigures>();
  // Newest first, so the first completed run seen for a pair and metric is its latest figure.
  const completed = runs
    .filter((run) => run.status === "completed")
    .sort((a, b) => b.startedAt - a.startedAt);

  for (const run of completed) {
    const compute = run.compute.toUpperCase();
    const key = JSON.stringify([run.modelName, compute]);
    const pair = pairs.get(key) ?? { modelName: run.modelName, compute, latest: {} };
    for (const metric of LANDING_METRICS) {
      if (pair.latest[metric]) continue;
      const value = displayFigure(run, metric);
      if (value !== null) pair.latest[metric] = { value, run };
    }
    pairs.set(key, pair);
  }

  const withFigures = [...pairs.values()].filter((pair) =>
    LANDING_METRICS.some((metric) => pair.latest[metric] !== undefined),
  );
  if (withFigures.length < MIN_PAIRS_FOR_LEADERS) return [];

  const leaders: Leader[] = [];
  for (const metric of LANDING_METRICS) {
    const higherIsBetter = SCORECARD_MEASURES[metric].higherIsBetter;
    let best: { pair: PairFigures; entry: { value: number; run: BenchmarkRunSummary } } | null =
      null;
    for (const pair of withFigures) {
      const entry = pair.latest[metric];
      if (!entry) continue;
      if (best === null || beats(entry, best.entry, higherIsBetter)) best = { pair, entry };
    }
    if (best === null) continue;
    leaders.push({
      metric,
      title: LEADER_TITLE[metric],
      modelName: best.pair.modelName,
      compute: best.pair.compute,
      value: best.entry.value,
      suiteName: best.entry.run.suiteName,
      startedAt: best.entry.run.startedAt,
    });
  }
  return leaders;
}
