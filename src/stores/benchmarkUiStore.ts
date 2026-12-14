import { create } from "zustand";
import type { ComputeTarget } from "../types";

/**
 * How the Compare page shows its runs: a scorecard by model or by compute, the history table, or one column
 * per ticked run with the settings that differ.
 */
export type CompareGroupBy = "model" | "compute" | "history" | "runs";

interface BenchmarkUiState {
  /** Runs ticked on the Runs tab. The Compare tab charts these. */
  selectedRunIds: string[];
  setSelectedRunIds: (ids: string[]) => void;

  /** Filters on the Runs tab. */
  runsCompute: "all" | ComputeTarget;
  runsSuite: string;
  runsModel: string;
  setRunsCompute: (value: "all" | ComputeTarget) => void;
  setRunsSuite: (value: string) => void;
  setRunsModel: (value: string) => void;

  /** Settings on the Compare tab. */
  compareGroupBy: CompareGroupBy;
  setCompareGroupBy: (value: CompareGroupBy) => void;
  /**
   * Models the Compute view compares. May name models with no runs now: the page falls back to the default
   * model when none of them has runs.
   */
  compareModels: string[];
  setCompareModels: (value: string[]) => void;
  /** The Runs view: show every setting, not only the ones that differ between the runs. */
  compareShowAllSettings: boolean;
  setCompareShowAllSettings: (value: boolean) => void;
}

/**
 * State of the benchmark tabs that must survive moving between them: the ticked runs, the Runs
 * filters and the Compare settings. Not persisted: it lasts for the session.
 */
export const useBenchmarkUiStore = create<BenchmarkUiState>((set) => ({
  selectedRunIds: [],
  setSelectedRunIds: (selectedRunIds) => set({ selectedRunIds }),

  runsCompute: "all",
  runsSuite: "all",
  runsModel: "all",
  setRunsCompute: (runsCompute) => set({ runsCompute }),
  setRunsSuite: (runsSuite) => set({ runsSuite }),
  setRunsModel: (runsModel) => set({ runsModel }),

  compareGroupBy: "model",
  setCompareGroupBy: (compareGroupBy) => set({ compareGroupBy }),
  compareModels: [],
  setCompareModels: (compareModels) => set({ compareModels }),
  compareShowAllSettings: false,
  setCompareShowAllSettings: (compareShowAllSettings) => set({ compareShowAllSettings }),
}));
