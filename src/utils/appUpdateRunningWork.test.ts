import { describe, expect, it } from "vitest";
import type { DownloadItem } from "../stores/downloadStore";
import type { DispatchTask } from "../types";
import { appUpdateBlockers } from "./appUpdateRunningWork";
import type { RunningWork } from "./runningWork";

const idle: RunningWork = {
  downloads: [],
  dispatchTasks: [],
  dispatchTitles: {},
  chatStreaming: false,
  chatCompacting: false,
  benchmarkRunning: false,
  playgroundImageJob: false,
  playgroundSpeechJob: false,
  ocrJob: false,
  runtimeUninstalling: false,
  appUpdateBusy: false,
};

const download = (label: string, status: DownloadItem["status"]): DownloadItem => ({
  id: label,
  label,
  received: 0,
  total: null,
  speed: 0,
  status,
  startedAt: 0,
});

const task = (goal: string, status: DispatchTask["status"]): DispatchTask => ({
  id: goal,
  sessionId: `s-${goal}`,
  scheduleId: null,
  goal,
  status,
  allowedTools: [],
  limits: { maxSteps: 0, maxMinutes: 0 },
  notes: "",
  report: null,
  error: null,
  steps: 0,
  skills: [],
  useMemory: true,
  memory: [],
  createdAt: 0,
  startedAt: null,
  finishedAt: null,
});

describe("appUpdateBlockers", () => {
  it("names each working Dispatch conversation and leaves out the chat line it streams through", () => {
    expect(
      appUpdateBlockers({
        ...idle,
        chatStreaming: true,
        dispatchTasks: [
          task("Sort notes", "running"),
          task("Plan trip", "needs_you"),
          task("Old", "done"),
        ],
      }),
    ).toEqual([
      'Dispatch conversation "Sort notes" is working.',
      'Dispatch conversation "Plan trip" is waiting for your approval.',
    ]);
  });

  it("is empty when nothing runs", () => {
    expect(appUpdateBlockers(idle)).toEqual([]);
  });

  it("lists each running chat, Playground, OCR and benchmark job", () => {
    expect(
      appUpdateBlockers({
        ...idle,
        chatStreaming: true,
        playgroundImageJob: true,
        playgroundSpeechJob: true,
        ocrJob: true,
        benchmarkRunning: true,
      }),
    ).toEqual([
      "A chat reply is streaming.",
      "A Playground image job is running.",
      "A Playground speech job is running.",
      "An OCR job is running.",
      "A benchmark run is in progress.",
    ]);
  });

  it("does not name a summary that is written, as the update prompt never has", () => {
    expect(appUpdateBlockers({ ...idle, chatCompacting: true })).toEqual([]);
  });

  it("lists one line per active download, by its label, and skips finished ones", () => {
    expect(
      appUpdateBlockers({
        ...idle,
        downloads: [
          download("org/model-a", "downloading"),
          download("GenieX runtime", "importing"),
          download("org/done", "finished"),
        ],
      }),
    ).toEqual([
      "Downloading or importing org/model-a.",
      "Downloading or importing GenieX runtime.",
    ]);
  });

  it("lists a runtime being uninstalled", () => {
    expect(appUpdateBlockers({ ...idle, runtimeUninstalling: true })).toEqual([
      "A runtime is being uninstalled.",
    ]);
  });

  it("does not name the app update itself", () => {
    expect(appUpdateBlockers({ ...idle, appUpdateBusy: true })).toEqual([]);
  });
});
