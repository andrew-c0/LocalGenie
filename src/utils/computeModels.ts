import type { BenchmarkRunSummary } from "../types";
import { runCountText } from "./scorecard";

/** A model that can be picked on the Compute view, with the compute targets and runs it has. */
export interface ComputeModelChoice {
  name: string;
  /** For example "GPU, NPU · 4 runs". */
  description: string;
}

interface ModelSummary {
  name: string;
  computes: string[];
  runCount: number;
}

/** The models among the runs, each with its compute targets (upper case, sorted) and run count. */
function summarize(runs: BenchmarkRunSummary[]): ModelSummary[] {
  const byName = new Map<string, { computes: Set<string>; runCount: number }>();
  for (const run of runs) {
    const entry = byName.get(run.modelName) ?? { computes: new Set<string>(), runCount: 0 };
    entry.computes.add(run.compute.toUpperCase());
    entry.runCount += 1;
    byName.set(run.modelName, entry);
  }
  return [...byName].map(([name, entry]) => ({
    name,
    computes: [...entry.computes].sort(),
    runCount: entry.runCount,
  }));
}

/** The models the Compute view can pick, by name. */
export function computeModelChoices(runs: BenchmarkRunSummary[]): ComputeModelChoice[] {
  return summarize(runs)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((model) => ({
      name: model.name,
      description: `${model.computes.join(", ")} · ${runCountText(model.runCount)}`,
    }));
}

/**
 * The model the Compute view starts with: the one with runs on the most compute targets. Ties go to the
 * model with more runs, then to the name. Undefined when there are no runs.
 */
export function defaultComputeModel(runs: BenchmarkRunSummary[]): string | undefined {
  const ranked = summarize(runs).sort(
    (a, b) =>
      b.computes.length - a.computes.length ||
      b.runCount - a.runCount ||
      a.name.localeCompare(b.name),
  );
  return ranked[0]?.name;
}

/**
 * The models the Compute view compares: the picked ones that still have runs. When none of the picks has runs
 * (none picked, or their runs were cleared), it falls back to the default model, so the view is never empty.
 */
export function pickedComputeModels(
  runs: BenchmarkRunSummary[],
  picked: readonly string[],
): string[] {
  const names = new Set(runs.map((run) => run.modelName));
  const valid = picked.filter((name) => names.has(name));
  if (valid.length > 0) return [...new Set(valid)].sort((a, b) => a.localeCompare(b));
  const fallback = defaultComputeModel(runs);
  return fallback === undefined ? [] : [fallback];
}

/** The compute targets (upper case, sorted) of the runs. */
export function computeTargetsOf(runs: BenchmarkRunSummary[]): string[] {
  return [...new Set(runs.map((run) => run.compute.toUpperCase()))].sort();
}
