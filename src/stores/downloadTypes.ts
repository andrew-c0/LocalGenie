import type { GGUFFile } from "../services/hubModels";
import type { PlaygroundDownloadProgress, PlaygroundModelKind } from "../types";
import type { HubFacetSummary } from "../utils/hubModelInfo";
import type { PlaygroundTransfer } from "../utils/playgroundTransfer";

// Download drawer types: the entries, what each kind of download carries, and their statuses.

/**
 * `queued` = requested by the app, not yet picked up by the download drawer.
 * The drawer owns the pipeline; other components only enqueue and read state.
 */
export type DownloadStatus =
  "queued" | "downloading" | "importing" | "finished" | "error" | "cancelled";

/** One GGUF file to fetch from a Hugging Face repo, with its sidecars (mmproj, mtp, …). */
export interface GGUFVariant {
  repoId: string;
  main: GGUFFile;
  sidecars: GGUFFile[];
  /** The repo's facets, stored with the imported model. */
  facets?: HubFacetSummary;
}

/** One QAIRT zip from Qualcomm AI Hub: what the pipeline downloads and then imports. */
export interface AihubDownload {
  /** GenieX name, `qualcomm/<display name>`. It is also the download id. */
  modelName: string;
  /** Public AI Hub asset URL. */
  downloadUrl: string;
  /** Download folder under Downloads, and the zip's file name in it. */
  folder: string;
  zipName: string;
  precision: string;
  facets: HubFacetSummary;
}

/** One runtime install or update, run by the drawer like a model download. Every runtime goes the same way. */
export interface RuntimeDownload {
  /** Registry id, such as `geniex`, `sd-cpp` or `sherpa-onnx`. */
  runtimeId: string;
  displayName: string;
  /** Release to install. The latest when omitted. A runtime with one release (GenieX) ignores it. */
  version?: string;
}

/**
 * A Playground model download. The backend fetches the files (and, for OCR, imports them) and reports
 * through the `playground-download-*` events; the drawer only shows them. It is never queued.
 */
export interface PlaygroundDownload {
  kind: PlaygroundModelKind;
  /** The model id the backend uses. The drawer id is `playground:<modelId>`. */
  modelId: string;
  /** The model's name, the drawer label. */
  name: string;
  /** The service the files come from, named in a failure. */
  source: string;
  /** Latest progress event: the file being fetched and its bytes. Null until the first one arrives. */
  progress: PlaygroundDownloadProgress | null;
  /** Bytes over all files and the speed, built from the events. Null until the first one arrives. */
  transfer: PlaygroundTransfer | null;
}

/** What starting a Playground download takes: the descriptor without its progress and transfer. */
export type PlaygroundStart = Omit<PlaygroundDownload, "progress" | "transfer">;

export interface DownloadItem {
  /** Unique key per download (repo ID for model downloads; GenieX name for AI Hub zips; `runtime:<id>` for runtimes; `playground:<id>` for Playground models). */
  id: string;
  label: string;
  /** What to fetch, kept so a cancelled download can be resumed. */
  variant?: GGUFVariant;
  /** AI Hub zip to fetch and import, kept so a cancelled download can be resumed. */
  aihub?: AihubDownload;
  /** Runtime install or update to run, kept so a cancelled install can be resumed. */
  runtime?: RuntimeDownload;
  /** A Playground model download, run by the backend. Retried through `retryPlaygroundDownload`, not the queue. */
  playground?: PlaygroundDownload;
  received: number;
  /** Total bytes, or null when the size is not known. */
  total: number | null;
  /** Bytes per second (smoothed). */
  speed: number;
  status: DownloadStatus;
  error?: string;
  /** Problems that did not stop the download, such as a skipped projector. Cleared when the entry is queued again. */
  warnings?: string[];
  startedAt: number;
  finishedAt?: number;
  /** Progress message during the import (or runtime install) phase. */
  importingProgress?: string;
  /**
   * Automatic retries used in this failure episode, 0 to `MAX_AUTO_RETRIES`. Undefined counts as 0. Reset when
   * the download finishes, when the user starts it again (Retry, Resume or a new request), and on a reconnect
   * once the budget ran out. Kept through a failure, so the next automatic retry sees how many went before.
   */
  autoRetries?: number;
  /** When the next automatic retry starts (epoch ms). Set only while a retry is scheduled; the card counts it down. */
  autoRetryAt?: number;
}

/** A drawer item that belongs to a Playground model download. */
export type PlaygroundItem = DownloadItem & { playground: PlaygroundDownload };
