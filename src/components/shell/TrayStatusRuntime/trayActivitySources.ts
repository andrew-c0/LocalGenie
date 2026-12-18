import { useChatStore } from "../../../stores/chatStore";
import { useDispatchStore } from "../../../stores/dispatchStore";
import { useDownloadStore } from "../../../stores/downloadStore";
import { dispatchActivityOf, dispatchTitlesOf, sameTitles } from "../../../utils/dispatchTask";
import { trayActivityOfDownload } from "../../../utils/downloadActivity";
import type { TrayActivity } from "../../../utils/trayStatus";

/**
 * Background work that the tray tooltip shows. `read` gives its activities now; `subscribe` calls back
 * whenever they may have changed, so the tooltip follows without polling.
 */
interface TrayActivitySource {
  read: () => TrayActivity[];
  subscribe: (onChange: () => void) => () => void;
}

const downloadSource: TrayActivitySource = {
  read: () =>
    useDownloadStore
      .getState()
      .downloads.map(trayActivityOfDownload)
      .filter((activity): activity is TrayActivity => activity !== null),
  subscribe: (onChange) => useDownloadStore.subscribe(onChange),
};

/** The tray line of each working Dispatch conversation. A rename moves the line, so the titles are watched too. */
const dispatchSource: TrayActivitySource = {
  read: () => {
    const titles = dispatchTitlesOf(useChatStore.getState().sessions);
    return useDispatchStore
      .getState()
      .tasks.map((task) => dispatchActivityOf(task, titles))
      .filter((activity): activity is TrayActivity => activity !== null);
  },
  subscribe: (onChange) => {
    const stopTasks = useDispatchStore.subscribe(onChange);
    let titles = dispatchTitlesOf(useChatStore.getState().sessions);
    const stopTitles = useChatStore.subscribe((state) => {
      const next = dispatchTitlesOf(state.sessions);
      if (sameTitles(titles, next)) return;
      titles = next;
      onChange();
    });
    return () => {
      stopTasks();
      stopTitles();
    };
  },
};

/**
 * Every source the tooltip merges: downloads, then Dispatch tasks. The tooltip and the runtime need no
 * other change when a source is added.
 */
export const TRAY_ACTIVITY_SOURCES: readonly TrayActivitySource[] = [
  downloadSource,
  dispatchSource,
];

/** The activities of every source, in source order. */
export function collectTrayActivities(): TrayActivity[] {
  return TRAY_ACTIVITY_SOURCES.flatMap((source) => source.read());
}
