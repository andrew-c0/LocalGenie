import type { BenchmarkRunSummary } from "../types";
import { type CompareMetric, metricValue } from "./compare";

/** The scorecard has one row per model, or one per model and compute target (for the models picked). */
export type ScorecardGrouping = "model" | "compute";

export interface MeasureInfo {
  label: string;
  unit: string;
  higherIsBetter: boolean;
  /** Turns the stored figure into the unit shown. */
  toDisplay: (stored: number) => number;
  /** Decimal places shown. */
  digits: number;
  /** How a figure short of the best reads: a ratio word ("3.4× slower") or points (keywords). */
  worse: { kind: "ratio"; word: string } | { kind: "points" };
}

/** Scorecard columns, in order. Speed comes first because rows are sorted by it. */
export const SCORECARD_METRICS: readonly CompareMetric[] = [
  "tokensPerSec",
  "ttft",
  "totalMs",
  "ram",
  "keywords",
];

export const SCORECARD_MEASURES: Readonly<Record<CompareMetric, MeasureInfo>> = {
  tokensPerSec: {
    label: "Speed",
    unit: "tok/s",
    higherIsBetter: true,
    toDisplay: (v) => v,
    digits: 1,
    worse: { kind: "ratio", word: "slower" },
  },
  ttft: {
    label: "First token",
    unit: "ms",
    higherIsBetter: false,
    toDisplay: (v) => v,
    digits: 0,
    worse: { kind: "ratio", word: "later" },
  },
  totalMs: {
    label: "Total time",
    unit: "s",
    higherIsBetter: false,
    toDisplay: (v) => v / 1000,
    digits: 2,
    worse: { kind: "ratio", word: "longer" },
  },
  ram: {
    label: "Peak RAM",
    unit: "GB",
    higherIsBetter: false,
    toDisplay: (v) => v,
    digits: 2,
    worse: { kind: "ratio", word: "more" },
  },
  keywords: {
    label: "Keywords",
    unit: "%",
    higherIsBetter: true,
    toDisplay: (v) => v,
    digits: 1,
    worse: { kind: "points" },
  },
};

export interface ScorecardCell {
  /** Mean of the group's runs with a figure, in the unit shown. */
  mean: number;
  min: number;
  max: number;
  /** Runs with a figure for this measure. */
  runs: number;
  /** Tied for the best figure. Only set when more than one group has a figure. */
  isBest: boolean;
  /** "3.4× slower" and the like. Null for the best, for a single group, or when no ratio is valid. */
  factor: string | null;
  /** Bar length from 0 to 1: the mean against the largest mean in its column. */
  share: number;
}

export interface ScorecardRow {
  key: string;
  /** The model's name, or the compute target's for a compute row. */
  name: string;
  /** Compute targets among the group's runs, upper case, sorted. */
  computes: string[];
  /** Every run in the group. */
  runCount: number;
  /** The line under the name: "NPU · 2 runs", or "model · 2 runs" on a compute row of several models. */
  detail: string;
  /** Absent when no run of the group has a figure for the measure. */
  cells: Partial<Record<CompareMetric, ScorecardCell>>;
}

export interface Scorecard {
  /** Columns: the measures that have a figure in at least one row. */
  measures: CompareMetric[];
  /** Fastest first, groups without a speed last, then by name. */
  rows: ScorecardRow[];
}

/** A figure in its unit, for example "312 ms" or "83.3%". The value is already in the unit shown. */
export function formatFigure(info: MeasureInfo, value: number): string {
  const text = value.toFixed(info.digits);
  return info.unit === "%" ? `${text}%` : `${text} ${info.unit}`;
}

/** Column heading: the name and the unit, for example "Speed (tok/s)". */
export function measureHeading(info: MeasureInfo): string {
  return `${info.label} (${info.unit})`;
}

/** The second heading line that says which way is better. */
export function directionText(info: MeasureInfo): string {
  return info.higherIsBetter ? "higher is better" : "lower is better";
}

/**
 * How far a figure falls short of the best, as text: a ratio ("3.4× slower") or points ("−12 pts").
 * Null when it cannot be computed (a zero value would divide by zero) or when the difference rounds to nothing.
 */
export function factorText(info: MeasureInfo, value: number, best: number): string | null {
  if (info.worse.kind === "points") {
    const points = Math.round((best - value) * 10) / 10;
    return points > 0 ? `−${points} pts` : null;
  }
  const ratio = info.higherIsBetter ? best / value : value / best;
  if (!Number.isFinite(ratio) || ratio <= 0) return null;
  // "1.0× more" would claim a difference the rounding does not show.
  if (ratio.toFixed(1) === "1.0") return "About the same";
  return `${ratio.toFixed(1)}× ${info.worse.word}`;
}

/** Tooltip text for a cell's spread over its runs, or null when the group has one run. */
export function spreadText(info: MeasureInfo, cell: ScorecardCell): string | null {
  if (cell.runs < 2) return null;
  return `Range ${formatFigure(info, cell.min)} to ${formatFigure(info, cell.max)} over ${cell.runs} runs`;
}

/** "1 run" or "3 runs". */
export function runCountText(count: number): string {
  return `${count} ${count === 1 ? "run" : "runs"}`;
}

/** A group of runs that becomes one row. */
interface RunGroup {
  key: string;
  name: string;
  /** The model the group's runs belong to. */
  model: string;
  runs: BenchmarkRunSummary[];
}

/**
 * Groups by model, or by model and compute target (so a compute row never mixes models). Model groups are
 * in name order; compute groups are sorted by model name, then compute target, so a model's rows sit together.
 */
function groupRuns(runs: BenchmarkRunSummary[], by: ScorecardGrouping): RunGroup[] {
  const groups = new Map<string, RunGroup>();
  for (const run of runs) {
    const compute = run.compute.toUpperCase();
    const key = by === "model" ? run.modelName : JSON.stringify([run.modelName, compute]);
    const group = groups.get(key) ?? {
      key,
      name: by === "model" ? run.modelName : compute,
      model: run.modelName,
      runs: [],
    };
    group.runs.push(run);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => a.model.localeCompare(b.model) || a.name.localeCompare(b.name),
  );
}

/** Build the scorecard: one row per group, its figures as means, the best and the bar lengths per column. */
export function buildScorecard(runs: BenchmarkRunSummary[], by: ScorecardGrouping): Scorecard {
  const models = new Set(runs.map((run) => run.modelName));
  const built: ScorecardRow[] = groupRuns(runs, by).map((group) => {
    const computes = [...new Set(group.runs.map((run) => run.compute.toUpperCase()))].sort();
    const count = runCountText(group.runs.length);
    let detail = `${computes.join(", ")} · ${count}`;
    if (by === "compute") detail = models.size > 1 ? `${group.model} · ${count}` : count;
    return {
      key: group.key,
      name: group.name,
      computes,
      runCount: group.runs.length,
      detail,
      cells: cellsOf(group.runs),
    };
  });
  const withFigures = built.filter((row) => SCORECARD_METRICS.some((m) => row.cells[m]));

  const measures = SCORECARD_METRICS.filter((m) => withFigures.some((row) => row.cells[m]));
  const rows = compareRows(withFigures, measures);

  // Model rows are fastest first; compute rows keep the model-then-compute order they were grouped in.
  return { measures, rows: by === "model" ? [...rows].sort(fastestFirst) : rows };
}

/**
 * Marks the best figure of each measure across the rows (ties included), with its factor and bar. Rows keep
 * their order. A measure that only one row has gets no Best and no factor.
 */
export function compareRows(
  rows: ScorecardRow[],
  measures: readonly CompareMetric[],
): ScorecardRow[] {
  let compared = rows;
  for (const metric of measures) compared = withComparison(compared, metric);
  return compared;
}

/** A group's figures for every measure, in display units. Comparisons are filled in later with `compareRows`. */
export function cellsOf(runs: BenchmarkRunSummary[]): ScorecardRow["cells"] {
  const cells: ScorecardRow["cells"] = {};
  for (const metric of SCORECARD_METRICS) {
    const cell = figureCell(runs, metric);
    if (cell) cells[metric] = cell;
  }
  return cells;
}

function figureCell(runs: BenchmarkRunSummary[], metric: CompareMetric): ScorecardCell | undefined {
  const info = SCORECARD_MEASURES[metric];
  const values: number[] = [];
  for (const run of runs) {
    const value = metricValue(run, metric);
    if (value !== null) values.push(info.toDisplay(value));
  }
  if (values.length === 0) return undefined;
  const sum = values.reduce((total, v) => total + v, 0);
  return {
    mean: sum / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    runs: values.length,
    isBest: false,
    factor: null,
    share: 0,
  };
}

/** Marks the best figure of one column (ties included) and sets each bar against the column's largest. */
function withComparison(rows: ScorecardRow[], metric: CompareMetric): ScorecardRow[] {
  const info = SCORECARD_MEASURES[metric];
  const means = rows.flatMap((row) => {
    const cell = row.cells[metric];
    return cell ? [cell.mean] : [];
  });
  const compared = means.length > 1;
  const best = info.higherIsBetter ? Math.max(...means) : Math.min(...means);
  const largest = Math.max(...means);

  return rows.map((row) => {
    const cell = row.cells[metric];
    if (!cell) return row;
    const isBest = compared && cell.mean === best;
    const factor = compared && !isBest ? factorText(info, cell.mean, best) : null;
    const share = largest > 0 ? Math.min(1, Math.max(0, cell.mean / largest)) : 0;
    return { ...row, cells: { ...row.cells, [metric]: { ...cell, isBest, factor, share } } };
  });
}

/** Fastest first; a group without a speed sorts last. Equal speeds, and groups without one, go by name. */
function fastestFirst(a: ScorecardRow, b: ScorecardRow): number {
  const speedA = a.cells.tokensPerSec?.mean;
  const speedB = b.cells.tokensPerSec?.mean;
  if (speedA !== undefined && speedB !== undefined && speedA !== speedB) return speedB - speedA;
  if (speedA !== undefined && speedB === undefined) return -1;
  if (speedA === undefined && speedB !== undefined) return 1;
  return a.name.localeCompare(b.name);
}
