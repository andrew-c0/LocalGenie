import { useMemo } from "react";
import { useAsyncData } from "../../hooks/useAsyncData";
import { useDispatchEntries } from "../../hooks/useConversationEntries";
import { usePlaygroundDownloads } from "../../hooks/usePlaygroundDownloads";
import { listBenchmarkRuns } from "../../services/benchmark";
import { listDownloadedModels } from "../../services/database";
import { useChatStore } from "../../stores/chatStore";
import { useDispatchStore } from "../../stores/dispatchStore";
import { useRuntimeStore } from "../../stores/runtimeStore";
import {
  type ActivityItem,
  benchmarkActivityOf,
  downloadedModelActivityOf,
  playgroundDownloadActivityOf,
  recentActivityOf,
  runtimeInstallActivityOf,
  scheduledRunActivityOf,
} from "../../utils/overviewActivity";

type RecentActivityStatus = "loading" | "ready" | "error";

/** The Recent activity reads: whether they have finished, the rows they make, and the first failure. */
export interface RecentActivityState {
  status: RecentActivityStatus;
  items: ActivityItem[];
  error: unknown;
}

/**
 * What finished recently, read from what the app keeps on this device: scheduled runs, downloaded models, completed
 * Playground downloads (image, speech and upscaling models, which are not imported into GenieX), completed benchmark
 * runs and runtimes the app installed (with their install time; the GenieX CLI has no stored time, so it is not listed). Nothing is fetched from the internet, so a failed read is shown as a message, with no retry. A failed
 * conversation read is shown by the continue section, so here it only keeps the list from reading as ready. The
 * runtime list is read at startup; until it arrives it adds no rows rather than holding the section back.
 */
export function useRecentActivity(): RecentActivityState {
  const sessionsLoaded = useChatStore((s) => s.sessionsLoaded);
  const dispatchLoaded = useDispatchStore((s) => s.loaded);
  const dispatchEntries = useDispatchEntries();
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const models = useAsyncData("installed-models", () => listDownloadedModels());
  const runs = useAsyncData("benchmark-runs", () => listBenchmarkRuns());
  const playground = usePlaygroundDownloads();

  const items = useMemo(
    () =>
      recentActivityOf([
        ...scheduledRunActivityOf(dispatchEntries),
        ...downloadedModelActivityOf(models.data ?? []),
        ...playgroundDownloadActivityOf(playground.records),
        ...benchmarkActivityOf(runs.data ?? []),
        ...runtimeInstallActivityOf(runtimes ?? []),
      ]),
    [dispatchEntries, models.data, playground.records, runs.data, runtimes],
  );

  if (models.status === "error") return { status: "error", items: [], error: models.error };
  if (runs.status === "error") return { status: "error", items: [], error: runs.error };
  if (playground.status === "error") return { status: "error", items: [], error: playground.error };
  if (
    !sessionsLoaded ||
    !dispatchLoaded ||
    models.status !== "ready" ||
    runs.status !== "ready" ||
    playground.status !== "ready"
  ) {
    return { status: "loading", items: [], error: null };
  }
  return { status: "ready", items, error: null };
}
