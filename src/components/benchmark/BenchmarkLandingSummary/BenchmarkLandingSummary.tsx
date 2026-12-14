import type { AsyncData } from "../../../hooks/useAsyncData";
import type { BenchmarkRunSummary } from "../../../types";
import { latestRunOf, leadersOf } from "../../../utils/benchmarkLanding";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonBlock } from "../../ui/Skeletons/SkeletonBlock";
import { BenchmarkStartSteps } from "../BenchmarkStartSteps/BenchmarkStartSteps";
import { LatestRunCard } from "../LatestRunCard/LatestRunCard";
import { LeaderTiles } from "../LeaderTiles/LeaderTiles";

interface BenchmarkLandingSummaryProps {
  /** The run list the landing reads once: its load status, the runs, the error and the retry. */
  runs: AsyncData<BenchmarkRunSummary[]>;
}

/**
 * The top of the Benchmarks landing, in the slot above the rows. While the runs load it shows skeletons shaped
 * like the card and the tiles; on a failed read it shows a retry. With no runs it shows the three start steps;
 * with runs, the latest run and the leaders.
 */
export function BenchmarkLandingSummary({ runs }: BenchmarkLandingSummaryProps) {
  if (runs.status === "error") {
    return <RetryBlock compact error={runs.error} subject="Benchmark runs" onRetry={runs.retry} />;
  }
  if (runs.data === null) {
    return (
      <Flex direction="column" gap="m" aria-busy="true">
        <SkeletonBlock height={164} />
        <SkeletonBlock height={92} />
      </Flex>
    );
  }

  const latest = latestRunOf(runs.data);
  if (latest === null) return <BenchmarkStartSteps />;
  const leaders = leadersOf(runs.data);

  return (
    <Flex direction="column" gap="m">
      <LatestRunCard latest={latest} />
      {leaders.length > 0 && <LeaderTiles leaders={leaders} />}
    </Flex>
  );
}
