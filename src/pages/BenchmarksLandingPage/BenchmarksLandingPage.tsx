import { BenchmarkLandingSummary } from "../../components/benchmark/BenchmarkLandingSummary/BenchmarkLandingSummary";
import { SectionLanding } from "../../components/ui/SectionLanding/SectionLanding";
import { useAsyncData } from "../../hooks/useAsyncData";
import { listBenchmarkRuns } from "../../services/benchmark";
import { useBenchmarkCounts } from "./useBenchmarkCounts";

/** The key of the one run-list read the landing makes. Its summary and the runs count both use that read. */
const RUNS_KEY = "benchmark-runs";

/**
 * Benchmarks landing: the newest run with its change and the leaders (or three start steps with no runs), then
 * one row per page with its count. The run list is read once here and shared with the counts.
 */
export default function BenchmarksLandingPage() {
  const runs = useAsyncData(RUNS_KEY, listBenchmarkRuns);
  const facts = useBenchmarkCounts(runs.data);
  return (
    <SectionLanding
      sectionId="benchmarks"
      title="Benchmarks"
      subtitle="Build prompts and test runs, run them on the loaded model, then compare speed and memory."
      slot={<BenchmarkLandingSummary runs={runs} />}
      facts={facts}
    />
  );
}
