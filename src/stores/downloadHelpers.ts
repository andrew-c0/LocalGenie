import type { PlaygroundDownloadView } from "../types";
import { SERVICE_NAMES } from "../utils/networkError";
import { playgroundPercent } from "../utils/playground";
import type { DownloadItem, DownloadStatus, PlaygroundItem } from "./downloadTypes";

// Pure helpers for the download drawer: active checks, drawer ids, entry views and progress. No state.

/** The service a download comes from, named in its failure text: a Playground model's source, AI Hub zips, runtime installs (GitHub), else Hugging Face. */
export function downloadSourceName(
  download: Pick<DownloadItem, "aihub" | "runtime" | "playground">,
): string {
  if (download.playground) return download.playground.source;
  if (download.aihub) return SERVICE_NAMES.aihub;
  if (download.runtime) return SERVICE_NAMES.github;
  return SERVICE_NAMES.huggingFace;
}

/** True while queued, downloading or importing. */
export function isDownloadActive(status: DownloadStatus | undefined): boolean {
  return status === "queued" || status === "downloading" || status === "importing";
}

/** Drawer id of a runtime's install or update: `runtime:<id>`. The backend's cancel takes the same id. */
export function runtimeDownloadId(runtimeId: string): string {
  return `runtime:${runtimeId}`;
}

/** Drawer id of a Playground model download: `playground:<model id>`, the id the backend's `cancel_download` takes. */
export function playgroundDownloadId(modelId: string): string {
  return `playground:${modelId}`;
}

/** True while the runtime's install or update is queued or running in the drawer. */
export function isRuntimeInstallActive(downloads: DownloadItem[], runtimeId: string): boolean {
  const id = runtimeDownloadId(runtimeId);
  return downloads.some((d) => d.id === id && isDownloadActive(d.status));
}

/**
 * The entries the drawer's pipeline starts: queued ones, other than Playground downloads, which the
 * backend runs and which are never queued.
 */
export function pipelineQueueOf(downloads: DownloadItem[]): DownloadItem[] {
  return downloads.filter((d) => d.status === "queued" && !d.playground);
}

/** True while the Playground model's download is running in the drawer. */
export function isPlaygroundDownloadActive(downloads: DownloadItem[], modelId: string): boolean {
  const id = playgroundDownloadId(modelId);
  return downloads.some((d) => d.id === id && isDownloadActive(d.status));
}

/** The model ids of the Playground downloads that are queued or running now. */
export function activePlaygroundModelIds(downloads: DownloadItem[]): Set<string> {
  const ids = new Set<string>();
  for (const download of downloads) {
    if (download.playground && isDownloadActive(download.status)) {
      ids.add(download.playground.modelId);
    }
  }
  return ids;
}

/**
 * The drawer entry an import event (`model-pull-*`, keyed by a Hugging Face repo id) belongs to. A
 * repo's own entry wins while it is active. Otherwise it is the one active Playground OCR download: an
 * OCR model imports under its repo, and the drawer has no entry for that repo. Null when neither
 * applies, so the caller keeps its own entry.
 */
export function importTargetOf(downloads: DownloadItem[], repoId: string): string | null {
  if (downloads.some((d) => d.id === repoId && isDownloadActive(d.status))) return repoId;
  const ocrActive = downloads.filter(
    (d) => d.playground?.kind === "ocr" && isDownloadActive(d.status),
  );
  return ocrActive.length === 1 ? (ocrActive[0]?.id ?? null) : null;
}

/**
 * What a model row shows of its Playground download, from the drawer entry. Running (also while an OCR
 * model is imported), failed and cancelled downloads have a view; any other entry, or none, has none.
 */
export function playgroundDownloadViewOf(
  item: DownloadItem | undefined,
): PlaygroundDownloadView | null {
  if (!item?.playground) return null;
  const { source, progress } = item.playground;
  if (isDownloadActive(item.status)) {
    return { status: "downloading", percent: playgroundPercent(progress), error: null, source };
  }
  if (item.status === "error" || item.status === "cancelled") {
    return {
      status: item.status,
      percent: null,
      error: item.error ?? null,
      source,
    };
  }
  return null;
}

/**
 * The drawer bar's fraction, 0 to 1, or null when the bar has no fraction yet (an indeterminate bar).
 * A Playground download's is its whole-download percentage; the others use their bytes.
 */
export function progressFractionOf(item: DownloadItem): number | null {
  if (item.playground) {
    const percent = playgroundPercent(item.playground.progress);
    return percent === null ? null : percent / 100;
  }
  return item.total && item.total > 0 ? item.received / item.total : null;
}

export function isPlaygroundItem(item: DownloadItem): item is PlaygroundItem {
  return item.playground !== undefined;
}

/** Apply `change` to a model's Playground entry, only while that download is still active. */
export function updateActivePlayground(
  downloads: DownloadItem[],
  modelId: string,
  change: (item: PlaygroundItem) => Partial<DownloadItem>,
): DownloadItem[] {
  const id = playgroundDownloadId(modelId);
  return downloads.map((d) => {
    if (d.id !== id || !isPlaygroundItem(d) || !isDownloadActive(d.status)) return d;
    return { ...d, ...change(d) };
  });
}

/**
 * Retry bookkeeping that follows a status change. A finished download starts a fresh budget; any status
 * but a failure drops a scheduled retry, since the retry has either started or no longer applies.
 */
export function retryFieldsFor(status: DownloadStatus): Partial<DownloadItem> {
  if (status === "finished") return { autoRetries: 0, autoRetryAt: undefined };
  if (status === "error") return {};
  return { autoRetryAt: undefined };
}
