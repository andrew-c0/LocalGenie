import type { BenchmarkRunSummary } from "../types";
import type { CompareMetric } from "./compare";
import { metricValue } from "./compare";
import { formatDateTime } from "./dateTime";
import {
  formatFigure,
  type MeasureInfo,
  runCountText,
  SCORECARD_MEASURES,
  SCORECARD_METRICS,
} from "./scorecard";

/** One run's figure, in the unit shown. */
interface HistoryPoint {
  runId: string;
  startedAt: number;
  value: number;
}

/**
 * The latest run against the one before it that has a figure. `moved` gives the direction (up is a bigger
 * number), whether that is good for the measure, and the size of the move in percent or points.
 */
export type HistoryChange =
  | { kind: "first" }
  | { kind: "none" }
  | { kind: "fromZero" }
  | { kind: "moved"; up: boolean; good: boolean; amount: number; unit: "percent" | "points" };

export interface HistoryCell {
  /** The runs with a figure for the measure, oldest first. */
  points: HistoryPoint[];
  /** The newest figure, in the unit shown. */
  latest: number;
  change: HistoryChange;
}

/** One model on one compute target. A row never mixes compute targets. */
export interface HistoryRow {
  key: string;
  name: string;
  /** Upper case, for example "NPU". */
  compute: string;
  /** Every run of the model on this compute target. */
  runCount: number;
  cells: Partial<Record<CompareMetric, HistoryCell>>;
}

/** The benchmark compare table: the measure columns, and one row per model and compute target. */
export interface CompareHistoryTable {
  /** Columns: the scorecard measures that have a figure in at least one row. */
  measures: CompareMetric[];
  /** By model name, then compute target. */
  rows: HistoryRow[];
}

/** Changes below this are "No change": one percent, or one point for the keyword rate. */
const NO_CHANGE_BELOW = 1;

/** The sparkline's y range is at least this share of the mean, so tiny differences look flat. */
const SPAN_FLOOR_SHARE = 0.1;

/** Sparkline height in pixels, and the inset that keeps the end dot inside the box. */
export const SPARK_HEIGHT = 28;
const SPARK_INSET = 4;

/** The tooltip lists at most this many of the latest runs. */
const TOOLTIP_RUNS = 10;

/**
 * Build the history: one row per model and compute target, each measure as the latest figure, its change and
 * the runs in start order. Columns are the scorecard measures that have a figure somewhere.
 */
export function buildHistory(runs: BenchmarkRunSummary[]): CompareHistoryTable {
  const groups = new Map<string, BenchmarkRunSummary[]>();
  const ordered = [...runs].sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id));
  for (const run of ordered) {
    const key = JSON.stringify([run.modelName, run.compute.toUpperCase()]);
    groups.set(key, [...(groups.get(key) ?? []), run]);
  }

  const built: HistoryRow[] = [...groups].map(([key, groupRuns]) => ({
    key,
    name: groupRuns[0].modelName,
    compute: groupRuns[0].compute.toUpperCase(),
    runCount: groupRuns.length,
    cells: cellsOf(groupRuns),
  }));
  const rows = built
    .filter((row) => Object.keys(row.cells).length > 0)
    .sort((a, b) => a.name.localeCompare(b.name) || a.compute.localeCompare(b.compute));
  const measures = SCORECARD_METRICS.filter((m) => rows.some((row) => row.cells[m]));
  return { measures, rows };
}

function cellsOf(runs: BenchmarkRunSummary[]): HistoryRow["cells"] {
  const cells: HistoryRow["cells"] = {};
  for (const metric of SCORECARD_METRICS) {
    const cell = cellOf(runs, metric);
    if (cell) cells[metric] = cell;
  }
  return cells;
}

function cellOf(runs: BenchmarkRunSummary[], metric: CompareMetric): HistoryCell | undefined {
  const info = SCORECARD_MEASURES[metric];
  const points: HistoryPoint[] = [];
  for (const run of runs) {
    const value = metricValue(run, metric);
    if (value !== null) {
      points.push({ runId: run.id, startedAt: run.startedAt, value: info.toDisplay(value) });
    }
  }
  if (points.length === 0) return undefined;

  const latest = points[points.length - 1].value;
  const change =
    points.length === 1
      ? { kind: "first" as const }
      : changeOf(info, points[points.length - 2].value, latest);
  return { points, latest, change };
}

/** How the latest figure moved from the previous one, for a measure with the given direction. */
export function changeOf(info: MeasureInfo, previous: number, latest: number): HistoryChange {
  const diff = latest - previous;
  if (info.worse.kind === "points") {
    if (Math.abs(diff) < NO_CHANGE_BELOW) return { kind: "none" };
    return moved(info, diff, Math.round(Math.abs(diff)), "points");
  }
  // A zero previous figure has no percentage: say so rather than divide by zero.
  if (previous === 0) return latest === 0 ? { kind: "none" } : { kind: "fromZero" };
  const percent = (diff / Math.abs(previous)) * 100;
  if (Math.abs(percent) < NO_CHANGE_BELOW) return { kind: "none" };
  return moved(info, diff, Math.round(Math.abs(percent)), "percent");
}

function moved(
  info: MeasureInfo,
  diff: number,
  amount: number,
  unit: "percent" | "points",
): HistoryChange {
  const up = diff > 0;
  return { kind: "moved", up, good: info.higherIsBetter ? up : !up, amount, unit };
}

/** The change as text: "12% better", "5 pts worse", "No change", "First run" or "Was 0". */
export function changeText(change: HistoryChange): string {
  switch (change.kind) {
    case "first":
      return "First run";
    case "none":
      return "No change";
    case "fromZero":
      return "Was 0";
    case "moved": {
      const amount = change.unit === "percent" ? `${change.amount}%` : `${change.amount} pts`;
      return `${amount} ${change.good ? "better" : "worse"}`;
    }
  }
}

/** Which colour the change takes. The text and arrow carry the meaning too. */
export function changeTone(change: HistoryChange): "good" | "bad" | "neutral" {
  if (change.kind !== "moved") return "neutral";
  return change.good ? "good" : "bad";
}

/** Row detail under the name, for example "NPU · 5 runs". */
export function historyRowDetail(row: HistoryRow): string {
  return `${row.compute} · ${runCountText(row.runCount)}`;
}

interface SparkPoint {
  x: number;
  y: number;
}

interface SparkGeometry {
  /** One point per run, evenly spaced, oldest first. */
  points: SparkPoint[];
  /** The line through the points; empty with fewer than two runs. */
  path: string;
}

/**
 * The sparkline of a row's runs, in a box of the given width and height. Runs are evenly spaced, oldest to
 * newest. The y range is at least a tenth of the mean, so noise stays flat; a flat series sits in the middle.
 * One run has one point (the dot) in the middle.
 */
export function sparklineGeometry(
  values: number[],
  width: number,
  height: number = SPARK_HEIGHT,
): SparkGeometry {
  if (values.length === 0) return { points: [], path: "" };
  if (values.length === 1) return { points: [{ x: width / 2, y: height / 2 }], path: "" };

  const low = Math.min(...values);
  const high = Math.max(...values);
  const mean = values.reduce((total, v) => total + v, 0) / values.length;
  // The `|| 1` keeps a flat series at zero from dividing by zero.
  const span = Math.max(high - low, Math.abs(mean) * SPAN_FLOOR_SHARE) || 1;
  const bottomOfRange = (low + high) / 2 - span / 2;

  const top = SPARK_INSET;
  const bottom = height - SPARK_INSET;
  const left = SPARK_INSET;
  const right = width - SPARK_INSET;
  const points = values.map((value, index) => {
    const share = (value - bottomOfRange) / span;
    return {
      x: left + (index * (right - left)) / (values.length - 1),
      y: bottom - share * (bottom - top),
    };
  });
  const path = points.map((p, index) => `${index === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  return { points, path };
}

interface HistoryTooltipLine {
  runId: string;
  text: string;
}

interface HistoryTooltip {
  /** "3 runs", or "Last 10 of 14 runs" when the list is cut. */
  heading: string;
  /** The latest runs, oldest first: the start time and the figure. */
  lines: HistoryTooltipLine[];
}

/** The tooltip of a cell: the runs' start times and figures, the latest ten at most. */
export function historyTooltip(cell: HistoryCell, info: MeasureInfo): HistoryTooltip {
  const { points } = cell;
  const shown = points.slice(-TOOLTIP_RUNS);
  const heading =
    points.length > TOOLTIP_RUNS
      ? `Last ${TOOLTIP_RUNS} of ${runCountText(points.length)}`
      : runCountText(points.length);
  const lines = shown.map((point) => ({
    runId: point.runId,
    text: `${formatDateTime(point.startedAt) ?? ""}: ${formatFigure(info, point.value)}`,
  }));
  return { heading, lines };
}

/** Heading of the first column of the history table, on screen and in the image. */
export const HISTORY_NAME_HEADING = "Model and compute";
