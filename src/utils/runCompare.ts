import type { BenchmarkRunSummary, BenchmarkSuiteMode } from "../types";
import { formatDateTime } from "./dateTime";
import { formatGigabytes } from "./format";
import { cellsOf, compareRows, SCORECARD_METRICS, type ScorecardRow } from "./scorecard";

/** Most runs shown side by side. When more are ticked, the newest are kept. */
export const RUN_COLUMN_LIMIT = 6;
/** Fewest ticked runs that make a comparison. */
export const MIN_RUNS_TO_COMPARE = 2;

/** Shown for a setting that a run saved without its settings does not have. Never counts as a difference. */
export const NOT_RECORDED = "Not recorded";

/** One run's value for a setting. `key` is what two runs are compared by; `text` is what is shown. */
type SettingValue = { kind: "value"; text: string; key: string } | { kind: "unrecorded" };

export interface SettingRow {
  key: string;
  label: string;
  /** One value per shown run, in the same order as the runs. */
  values: SettingValue[];
  /** The shown runs have at least two different recorded values for this setting. */
  differs: boolean;
}

interface RunHeading {
  /** The model's name. */
  model: string;
  /** "NPU · 12/14/2026, 10:30:00 AM": the compute target, then when the run started. */
  detail: string;
}

/** Everything the Runs view shows, built from the ticked runs. */
export interface RunCompareData {
  /** The runs drawn as columns: oldest first, at most RUN_COLUMN_LIMIT of the ticked runs (the newest). */
  runs: BenchmarkRunSummary[];
  /** How many runs are ticked, before the limit. */
  tickedCount: number;
  /** One row per shown run, in the same order as `runs`; each figure carries its Best tag, factor and bar. */
  results: ScorecardRow[];
  /** Every setting, in display order. The view decides which to show. */
  settings: SettingRow[];
  /** Shown runs saved without their settings. */
  unrecordedCount: number;
}

export function runHeading(run: BenchmarkRunSummary): RunHeading {
  return {
    model: run.modelName,
    detail: `${run.compute.toUpperCase()} · ${formatDateTime(run.startedAt) ?? ""}`,
  };
}

/** Runs are ordered by start, oldest first; the newest RUN_COLUMN_LIMIT are kept when there are more. */
function shownRuns(ticked: BenchmarkRunSummary[]): BenchmarkRunSummary[] {
  const ordered = [...ticked].sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id));
  return ordered.slice(-RUN_COLUMN_LIMIT);
}

const MODE_LABELS: Record<BenchmarkSuiteMode, string> = {
  independent: "Independent",
  conversation: "Conversation",
};

const plain = (text: string): SettingValue => ({ kind: "value", text, key: text });

/**
 * A setting that a run saved without its settings does not have: "Not recorded" for those runs. On a
 * recorded run a null means the default (or off), shown as `empty`.
 */
function recorded<T extends string | number>(
  run: BenchmarkRunSummary,
  raw: T | null,
  format: (value: T) => string,
  empty: string,
): SettingValue {
  if (raw === null) {
    return run.config.configRecorded
      ? { kind: "value", text: empty, key: "null" }
      : { kind: "unrecorded" };
  }
  return { kind: "value", text: format(raw), key: String(raw) };
}

/** A setting that is always known for the run, so a null only ever shows as `empty`. */
function optional<T extends string | number | boolean>(
  raw: T | null,
  format: (value: T) => string,
  empty: string,
): SettingValue {
  if (raw === null) return { kind: "value", text: empty, key: "null" };
  return { kind: "value", text: format(raw), key: String(raw) };
}

const asText = (value: string) => value;
const numberText = (value: number) => String(value);

interface SettingField {
  key: string;
  label: string;
  read: (run: BenchmarkRunSummary) => SettingValue;
}

/** The settings in display order. */
const SETTING_FIELDS: SettingField[] = [
  { key: "model", label: "Model", read: (r) => plain(r.modelName) },
  { key: "compute", label: "Compute", read: (r) => plain(r.compute.toUpperCase()) },
  { key: "mode", label: "Run mode", read: (r) => plain(MODE_LABELS[r.mode]) },
  { key: "warmupRuns", label: "Warmup runs", read: (r) => plain(String(r.warmupRuns)) },
  { key: "repetitions", label: "Repetitions", read: (r) => plain(String(r.repetitions)) },
  {
    key: "precision",
    label: "Precision",
    read: (r) => recorded(r, r.config.precision, asText, "—"),
  },
  {
    key: "nctx",
    label: "Context size",
    read: (r) => recorded(r, r.config.nctx, numberText, "Default"),
  },
  {
    key: "ngl",
    label: "GPU layers",
    read: (r) => recorded(r, r.config.ngl, numberText, "Default"),
  },
  {
    key: "specType",
    label: "Speculative decoding",
    read: (r) => recorded(r, r.config.specType, asText, "Off"),
  },
  {
    key: "specDraftModel",
    label: "Draft model",
    read: (r) => recorded(r, r.config.specDraftModel, asText, "—"),
  },
  {
    key: "specNMax",
    label: "Speculative n max",
    read: (r) => recorded(r, r.config.specNMax, numberText, "—"),
  },
  {
    key: "specNMin",
    label: "Speculative n min",
    read: (r) => recorded(r, r.config.specNMin, numberText, "—"),
  },
  {
    key: "specPMin",
    label: "Speculative p min",
    read: (r) => recorded(r, r.config.specPMin, numberText, "—"),
  },
  {
    key: "temperature",
    label: "Temperature",
    read: (r) => optional(r.config.temperature, numberText, "—"),
  },
  { key: "topP", label: "Top P", read: (r) => optional(r.config.topP, numberText, "—") },
  {
    key: "maxTokens",
    label: "Max tokens",
    read: (r) => optional(r.config.maxTokens, numberText, "—"),
  },
  { key: "seed", label: "Seed", read: (r) => recorded(r, r.config.seed, numberText, "Default") },
  {
    key: "powerMode",
    label: "Power mode",
    read: (r) => optional(r.config.powerMode, asText, "Default"),
  },
  {
    key: "windowsPowerPlan",
    label: "Windows power plan",
    read: (r) => optional(r.config.windowsPowerPlan, asText, "—"),
  },
  {
    key: "powerSource",
    label: "Power source",
    read: (r) =>
      optional(r.config.onBattery, (onBattery) => (onBattery ? "On battery" : "Plugged in"), "—"),
  },
  {
    key: "geniexVersion",
    label: "GenieX version",
    read: (r) => recorded(r, r.config.geniexVersion, asText, "—"),
  },
  { key: "chipset", label: "Chipset", read: (r) => recorded(r, r.config.chipset, asText, "—") },
  {
    key: "totalMemory",
    label: "Total memory",
    read: (r) => recorded(r, r.config.totalMemoryBytes, formatGigabytes, "—"),
  },
  { key: "suite", label: "Suite", read: (r) => plain(r.suiteName) },
];

/** Two values differ when the shown runs have more than one recorded value between them. */
function differs(values: SettingValue[]): boolean {
  const keys = new Set<string>();
  for (const value of values) {
    if (value.kind === "value") keys.add(value.key);
  }
  return keys.size > 1;
}

/** Every setting for the runs, in display order, with whether they differ. */
export function settingRows(runs: BenchmarkRunSummary[]): SettingRow[] {
  return SETTING_FIELDS.map((field) => {
    const values = runs.map((run) => field.read(run));
    return { key: field.key, label: field.label, values, differs: differs(values) };
  });
}

/** The settings to show: all of them, or only those that differ between the runs. */
export function visibleSettingRows(rows: SettingRow[], showAll: boolean): SettingRow[] {
  return showAll ? rows : rows.filter((row) => row.differs);
}

/** The line above the Runs view: how many runs are ticked, and when only the newest are drawn. */
export function runColumnsNote(tickedCount: number): string {
  if (tickedCount === 0) return "No runs ticked.";
  if (tickedCount === 1) return "1 run ticked.";
  if (tickedCount <= RUN_COLUMN_LIMIT) return `${tickedCount} runs ticked, oldest first.`;
  return `${tickedCount} runs ticked. Showing the newest ${RUN_COLUMN_LIMIT}, oldest first.`;
}

/** Builds the Runs view from the ticked runs. Pure: the page passes the ticked runs in. */
export function buildRunCompare(ticked: BenchmarkRunSummary[]): RunCompareData {
  const runs = shownRuns(ticked);
  const rows: ScorecardRow[] = runs.map((run) => ({
    key: run.id,
    name: run.modelName,
    computes: [run.compute.toUpperCase()],
    runCount: 1,
    detail: runHeading(run).detail,
    cells: cellsOf([run]),
  }));
  return {
    runs,
    tickedCount: ticked.length,
    results: compareRows(rows, SCORECARD_METRICS),
    settings: settingRows(runs),
    unrecordedCount: runs.filter((run) => !run.config.configRecorded).length,
  };
}
