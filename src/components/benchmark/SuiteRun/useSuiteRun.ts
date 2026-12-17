import { useCallback } from "react";
import { useShallow } from "zustand/react/shallow";
import { cancelBenchmarkRun, startBenchmarkRun } from "../../../services/benchmark";
import { type BenchmarkRunPhase, useBenchmarkRunStore } from "../../../stores/benchmarkRunStore";
import type { BenchmarkRunRequest } from "../../../types";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";

/**
 * The run as one suite's page sees it, and the start and cancel actions. The run and its events live in
 * `benchmarkRunStore`, so leaving the page does not stop or lose the run. This page sees a run only when
 * it is this suite's; one run executes at a time, so `busyElsewhere` blocks a start while another suite runs.
 */
export function useSuiteRun(suiteId: string) {
  const run = useBenchmarkRunStore(
    useShallow((s) => ({
      suiteId: s.suiteId,
      phase: s.phase,
      steps: s.steps,
      finished: s.finished,
      error: s.error,
      startedAt: s.startedAt,
    })),
  );
  const ownRun = run.suiteId === suiteId;

  const start = useCallback(async (params: Omit<BenchmarkRunRequest, "runId">) => {
    const runId = crypto.randomUUID();
    useBenchmarkRunStore.getState().begin(runId, params.suiteId);
    try {
      await startBenchmarkRun({ runId, ...params });
    } catch (e) {
      useBenchmarkRunStore.getState().failStart(errorMessage(e, "Could not start the run."));
    }
  }, []);

  const cancel = useCallback(async () => {
    const runId = useBenchmarkRunStore.getState().runId;
    if (!runId) return;
    try {
      await cancelBenchmarkRun(runId);
    } catch (e) {
      toast.error("Could not cancel the run", errorMessage(e));
    }
  }, []);

  const phase: BenchmarkRunPhase = ownRun ? run.phase : "idle";
  return {
    phase,
    steps: ownRun ? run.steps : [],
    finished: ownRun ? run.finished : null,
    error: ownRun ? run.error : null,
    startedAt: ownRun ? run.startedAt : null,
    busyElsewhere: run.phase === "running" && !ownRun,
    start,
    cancel,
  };
}
