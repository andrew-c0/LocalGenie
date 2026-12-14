import { useMemo } from "react";
import { useAsyncData } from "../../hooks/useAsyncData";
import { useDispatchEntries } from "../../hooks/useConversationEntries";
import { listBenchmarkRuns } from "../../services/benchmark";
import { listDownloadedModels } from "../../services/database";
import { useChatStore } from "../../stores/chatStore";
import { useDispatchStore } from "../../stores/dispatchStore";
import {
  type ActivityItem,
  benchmarkActivityOf,
  downloadActivityOf,
  recentActivityOf,
  scheduledRunActivityOf,
} from "../../utils/overviewActivity";

export type RecentActivityStatus = "loading" | "ready" | "error";

/** The Recent activity reads: whether they have finished, the rows they make, and the first failure. */
export interface RecentActivityState {
  status: RecentActivityStatus;
  items: ActivityItem[];
  error: unknown;
}

/**
 * What finished recently, read from what the app keeps on this device: scheduled runs, downloaded models and completed
 * benchmark runs. Runtime installs have no stored time the app can read, so they are not listed. Nothing is fetched
 * from the internet, so a failed read is shown as a message, with no retry. A failed conversation read is shown by the
 * continue section, so here it only keeps the list from reading as ready.
 */
export function useRecentActivity(): RecentActivityState {
  const sessionsLoaded = useChatStore((s) => s.sessionsLoaded);
  const dispatchLoaded = useDispatchStore((s) => s.loaded);
  const dispatchEntries = useDispatchEntries();
  const models = useAsyncData("installed-models", () => listDownloadedModels());
  const runs = useAsyncData("benchmark-runs", () => listBenchmarkRuns());

  const items = useMemo(
    () =>
      recentActivityOf([
        ...scheduledRunActivityOf(dispatchEntries),
        ...downloadActivityOf(models.data ?? []),
        ...benchmarkActivityOf(runs.data ?? []),
      ]),
    [dispatchEntries, models.data, runs.data],
  );

  if (models.status === "error") return { status: "error", items: [], error: models.error };
  if (runs.status === "error") return { status: "error", items: [], error: runs.error };
  if (!sessionsLoaded || !dispatchLoaded || models.status !== "ready" || runs.status !== "ready") {
    return { status: "loading", items: [], error: null };
  }
  return { status: "ready", items, error: null };
}
