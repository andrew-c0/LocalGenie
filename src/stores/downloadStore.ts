import { create } from "zustand";
import type { PlaygroundDownloadProgress } from "../types";
import { nextAutoRetries, type RetryTrigger } from "../utils/downloadAutoRetry";
import { advancePlaygroundTransfer, playgroundTotalBytes } from "../utils/playgroundTransfer";
import {
  isDownloadActive,
  playgroundDownloadId,
  retryFieldsFor,
  runtimeDownloadId,
  updateActivePlayground,
} from "./downloadHelpers";
import type {
  AihubDownload,
  DownloadItem,
  DownloadStatus,
  GGUFVariant,
  PlaygroundStart,
  RuntimeDownload,
} from "./downloadTypes";

export * from "./downloadHelpers";
// Types and helpers live in downloadTypes.ts and downloadHelpers.ts; re-exported so existing imports keep working.
export * from "./downloadTypes";

interface DownloadState {
  downloads: DownloadItem[];
  /** Queue a GGUF variant for download. Ignored while the same repo is already active. */
  enqueue: (variant: GGUFVariant) => void;
  /** Queue an AI Hub zip. Ignored while the same model is already active. */
  enqueueAihub: (download: AihubDownload) => void;
  /** Queue a runtime install or update. Ignored while the same runtime's install is already active. */
  enqueueRuntime: (runtime: RuntimeDownload) => void;
  /**
   * Queue a cancelled or failed entry again; its fetch, import or install is kept on the entry. A manual
   * trigger starts a fresh retry budget; an automatic one counts one more automatic retry.
   */
  requeue: (id: string, trigger?: RetryTrigger) => void;
  /**
   * Show a Playground model download as running. Ignored while the same model is already active. Also restarts a
   * finished, failed or cancelled one, with the same retry-budget rule as `requeue`.
   */
  startPlayground: (download: PlaygroundStart, trigger?: RetryTrigger) => void;
  /** Set or clear when the next automatic retry of an entry starts. */
  setAutoRetryAt: (id: string, at: number | undefined) => void;
  /** Give an entry a fresh automatic retry budget (a reconnect after its budget ran out). */
  resetAutoRetryBudget: (id: string) => void;
  /** Record the latest progress of a running Playground download; its speed and size follow. Ignored once it is no longer active. */
  setPlaygroundProgress: (modelId: string, progress: PlaygroundDownloadProgress) => void;
  /** Mark an active Playground download finished. */
  finishPlayground: (modelId: string) => void;
  /** Mark an active Playground download failed. The raw error is kept; the drawer shows the friendly text. */
  failPlayground: (modelId: string, error: string) => void;
  /** Mark an active Playground download cancelled (not failed). */
  cancelPlayground: (modelId: string) => void;
  /** Insert or update a download entry (keeps existing fields). */
  upsert: (item: Partial<DownloadItem> & { id: string }) => void;
  /** Patch progress fields for an active download. */
  patchProgress: (id: string, received: number, total: number | null, speed: number) => void;
  /** Set import progress message during the import phase. */
  setImportingProgress: (id: string, progress: string) => void;
  /** Add a warning to an entry, once; the card shows it. */
  addWarning: (id: string, warning: string) => void;
  setStatus: (id: string, status: DownloadStatus, error?: string) => void;
  remove: (id: string) => void;
  clearFinished: () => void;
}

export const useDownloadStore = create<DownloadState>((set, get) => ({
  downloads: [],
  enqueue: (variant) => {
    const repoId = variant.repoId;
    if (isDownloadActive(get().downloads.find((d) => d.id === repoId)?.status)) return;
    get().upsert({
      id: repoId,
      label: repoId,
      variant,
      aihub: undefined,
      status: "queued",
      error: undefined,
      warnings: undefined,
      finishedAt: undefined,
      autoRetries: 0,
      autoRetryAt: undefined,
      startedAt: Date.now(),
    });
  },
  enqueueAihub: (download) => {
    const id = download.modelName;
    if (isDownloadActive(get().downloads.find((d) => d.id === id)?.status)) return;
    get().upsert({
      id,
      label: id,
      aihub: download,
      variant: undefined,
      status: "queued",
      error: undefined,
      finishedAt: undefined,
      autoRetries: 0,
      autoRetryAt: undefined,
      startedAt: Date.now(),
    });
  },
  enqueueRuntime: (runtime) => {
    const id = runtimeDownloadId(runtime.runtimeId);
    if (isDownloadActive(get().downloads.find((d) => d.id === id)?.status)) return;
    get().upsert({
      id,
      label: runtime.displayName,
      runtime,
      variant: undefined,
      aihub: undefined,
      received: 0,
      total: null,
      speed: 0,
      importingProgress: undefined,
      status: "queued",
      error: undefined,
      finishedAt: undefined,
      autoRetries: 0,
      autoRetryAt: undefined,
      startedAt: Date.now(),
    });
  },
  requeue: (id, trigger = "manual") => {
    const item = get().downloads.find((d) => d.id === id);
    if (!item || (!item.variant && !item.aihub && !item.runtime) || isDownloadActive(item.status)) {
      return;
    }
    get().upsert({
      id,
      status: "queued",
      error: undefined,
      // A queued run checks the projector again, so the old warnings no longer hold.
      warnings: undefined,
      finishedAt: undefined,
      autoRetries: nextAutoRetries(item, trigger),
      autoRetryAt: undefined,
      startedAt: Date.now(),
    });
  },
  startPlayground: (download, trigger = "manual") => {
    const id = playgroundDownloadId(download.modelId);
    const existing = get().downloads.find((d) => d.id === id);
    if (isDownloadActive(existing?.status)) return;
    get().upsert({
      id,
      label: download.name,
      playground: { ...download, progress: null, transfer: null },
      variant: undefined,
      aihub: undefined,
      runtime: undefined,
      received: 0,
      total: null,
      speed: 0,
      importingProgress: undefined,
      status: "downloading",
      error: undefined,
      finishedAt: undefined,
      autoRetries: nextAutoRetries(existing, trigger),
      autoRetryAt: undefined,
      startedAt: Date.now(),
    });
  },
  setAutoRetryAt: (id, at) =>
    set((state) => ({
      downloads: state.downloads.map((d) => (d.id === id ? { ...d, autoRetryAt: at } : d)),
    })),
  resetAutoRetryBudget: (id) =>
    set((state) => ({
      downloads: state.downloads.map((d) => (d.id === id ? { ...d, autoRetries: 0 } : d)),
    })),
  setPlaygroundProgress: (modelId, progress) =>
    set((state) => ({
      downloads: updateActivePlayground(state.downloads, modelId, (item) => {
        const transfer = advancePlaygroundTransfer(item.playground.transfer, progress, Date.now());
        return {
          playground: { ...item.playground, progress, transfer },
          received: transfer.sample.received,
          total: playgroundTotalBytes(transfer),
          speed: transfer.sample.speed,
        };
      }),
    })),
  finishPlayground: (modelId) =>
    set((state) => ({
      downloads: updateActivePlayground(state.downloads, modelId, () => ({
        status: "finished",
        error: undefined,
        importingProgress: undefined,
        finishedAt: Date.now(),
        ...retryFieldsFor("finished"),
      })),
    })),
  failPlayground: (modelId, error) =>
    set((state) => ({
      downloads: updateActivePlayground(state.downloads, modelId, () => ({
        status: "error",
        error,
        importingProgress: undefined,
        finishedAt: Date.now(),
      })),
    })),
  cancelPlayground: (modelId) =>
    set((state) => ({
      downloads: updateActivePlayground(state.downloads, modelId, () => ({
        status: "cancelled",
        error: undefined,
        importingProgress: undefined,
        finishedAt: Date.now(),
        ...retryFieldsFor("cancelled"),
      })),
    })),
  upsert: (item) =>
    set((state) => {
      const existing = state.downloads.find((d) => d.id === item.id);
      if (existing) {
        return {
          downloads: state.downloads.map((d) => (d.id === item.id ? { ...d, ...item } : d)),
        };
      }
      return {
        downloads: [
          {
            label: item.id,
            received: 0,
            total: null,
            speed: 0,
            status: "downloading" as DownloadStatus,
            startedAt: Date.now(),
            ...item,
          },
          ...state.downloads,
        ],
      };
    }),
  patchProgress: (id, received, total, speed) =>
    set((state) => ({
      downloads: state.downloads.map((d) =>
        d.id === id && d.status === "downloading" ? { ...d, received, total, speed } : d,
      ),
    })),
  setImportingProgress: (id, progress) =>
    set((state) => ({
      downloads: state.downloads.map((d) =>
        d.id === id && d.status === "importing" ? { ...d, importingProgress: progress } : d,
      ),
    })),
  addWarning: (id, warning) =>
    set((state) => ({
      downloads: state.downloads.map((d) =>
        d.id === id && !d.warnings?.includes(warning)
          ? { ...d, warnings: [...(d.warnings ?? []), warning] }
          : d,
      ),
    })),
  setStatus: (id, status, error) =>
    set((state) => ({
      downloads: state.downloads.map((d) =>
        d.id === id
          ? {
              ...d,
              status,
              error,
              finishedAt: isDownloadActive(status) ? undefined : Date.now(),
              ...retryFieldsFor(status),
            }
          : d,
      ),
    })),
  remove: (id) => set((state) => ({ downloads: state.downloads.filter((d) => d.id !== id) })),
  clearFinished: () =>
    set((state) => ({
      downloads: state.downloads.filter((d) => isDownloadActive(d.status)),
    })),
}));
