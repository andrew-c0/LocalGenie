import { useChatEntries, useDispatchEntries } from "../../hooks/useConversationEntries";
import { useChatStore } from "../../stores/chatStore";
import { useDispatchScheduleStore } from "../../stores/dispatchScheduleStore";
import { useDispatchStore } from "../../stores/dispatchStore";
import { useDownloadStore } from "../../stores/downloadStore";
import { useModelStore } from "../../stores/modelStore";
import { useRuntimeStore } from "../../stores/runtimeStore";
import { continueEntriesOf } from "../../utils/overviewContinue";
import { waitingEntriesOf } from "../../utils/overviewNeeds";
import { upcomingRunsOf } from "../../utils/overviewSchedules";
import { showSetupStepsOf } from "../../utils/overviewSetup";
import { activeDownloadsOf, runtimeUpdatesOf } from "../../utils/overviewWork";
import type { RecentActivityState } from "./useRecentActivity";

/**
 * Whether the page shows the setup steps in place of its sections: no model is installed, every read has finished and
 * nothing else is shown. The steps wait for the reads, so they never flash over data still loading.
 */
export function useOverviewSetup(activity: RecentActivityState): boolean {
  const startupRead = useModelStore((s) => s.startupRead);
  const installedCount = useModelStore((s) => s.models.length);
  const sessionsLoaded = useChatStore((s) => s.sessionsLoaded);
  const dispatchLoaded = useDispatchStore((s) => s.loaded);
  const schedulesLoaded = useDispatchScheduleStore((s) => s.loaded);
  const schedules = useDispatchScheduleStore((s) => s.schedules);
  const downloads = useDownloadStore((s) => s.downloads);
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const updatesById = useRuntimeStore((s) => s.updatesById);
  const chatEntries = useChatEntries();
  const dispatchEntries = useDispatchEntries();

  const shownCount =
    waitingEntriesOf(dispatchEntries).length +
    continueEntriesOf([...chatEntries, ...dispatchEntries]).length +
    activity.items.length +
    activeDownloadsOf(downloads).length +
    runtimeUpdatesOf(runtimes, updatesById).length +
    upcomingRunsOf(schedules).length;

  return showSetupStepsOf({
    ready:
      startupRead &&
      sessionsLoaded &&
      dispatchLoaded &&
      schedulesLoaded &&
      activity.status === "ready",
    installedCount,
    shownCount,
  });
}
