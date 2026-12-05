import { useAppUpdateStore } from "../stores/appUpdateStore";
import { useBenchmarkRunStore } from "../stores/benchmarkRunStore";
import { useChatStore } from "../stores/chatStore";
import { useDispatchStore } from "../stores/dispatchStore";
import { useDownloadStore } from "../stores/downloadStore";
import { useOcrStore } from "../stores/ocrStore";
import { usePlaygroundStore } from "../stores/playgroundStore";
import { useRuntimeStore } from "../stores/runtimeStore";
import { useSpeechStore } from "../stores/speechStore";
import { dispatchTitlesOf } from "../utils/dispatchTask";
import { isAppUpdateWorking, type RunningWork } from "../utils/runningWork";
import { useDispatchTitles } from "./useDispatchTitles";

/** What is running now, for the screens that show it. Re-renders when any of it changes. */
export function useRunningWork(): RunningWork {
  const downloads = useDownloadStore((s) => s.downloads);
  const dispatchTasks = useDispatchStore((s) => s.tasks);
  const dispatchTitles = useDispatchTitles();
  const chatStreaming = useChatStore((s) => s.isStreaming);
  const chatCompacting = useChatStore((s) => s.compacting);
  const benchmarkRunning = useBenchmarkRunStore((s) => s.phase === "running");
  const playgroundImageJob = usePlaygroundStore((s) => s.job !== null);
  const playgroundSpeechJob = useSpeechStore((s) => s.job !== null);
  const ocrJob = useOcrStore((s) => s.job !== null);
  const runtimeUninstalling = useRuntimeStore((s) => s.removingIds.length > 0);
  const appUpdateBusy = useAppUpdateStore((s) => isAppUpdateWorking(s.status));

  return {
    downloads,
    dispatchTasks,
    dispatchTitles,
    chatStreaming,
    chatCompacting,
    benchmarkRunning,
    playgroundImageJob,
    playgroundSpeechJob,
    ocrJob,
    runtimeUninstalling,
    appUpdateBusy,
  };
}

/**
 * What is running right now, read from the stores when the user asks to quit or close. The guards call it at
 * the moment of the request, so the list is current. Same fields as `useRunningWork`.
 */
export function readRunningWork(): RunningWork {
  const chat = useChatStore.getState();
  return {
    downloads: useDownloadStore.getState().downloads,
    dispatchTasks: useDispatchStore.getState().tasks,
    dispatchTitles: dispatchTitlesOf(chat.sessions),
    chatStreaming: chat.isStreaming,
    chatCompacting: chat.compacting,
    benchmarkRunning: useBenchmarkRunStore.getState().phase === "running",
    playgroundImageJob: usePlaygroundStore.getState().job !== null,
    playgroundSpeechJob: useSpeechStore.getState().job !== null,
    ocrJob: useOcrStore.getState().job !== null,
    runtimeUninstalling: useRuntimeStore.getState().removingIds.length > 0,
    appUpdateBusy: isAppUpdateWorking(useAppUpdateStore.getState().status),
  };
}
