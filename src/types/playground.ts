// Playground shared types: model links, compute devices, downloads and the Playground model kinds.

/** The pages a curated Playground model links to, from its catalog entry. */
export interface PlaygroundModelLinks {
  /** The Hugging Face repo whose README is the model card, or null when none is published. */
  cardRepo: string | null;
  /** The page the model's files come from. */
  sourceUrl: string;
  /** The model's documentation page, or null when there is none. */
  docsUrl: string | null;
}

export type PlaygroundDeviceKind = "cpu" | "gpu" | "npu" | "other";

/** One compute device the installed stable-diffusion.cpp build reports, from `playground_list_devices`. */
export interface PlaygroundDevice {
  /** The id sent as `device` in a generate request. */
  name: string;
  description: string;
  kind: PlaygroundDeviceKind;
}

/** Result of `playground_delete_model` and `playground_delete_speech_model`: the bytes removed from disk. */
export interface PlaygroundDeleteResult {
  freedBytes: number;
}

/** `playground-download-progress`. `total` is 0 when the size of the current file is not known. */
export interface PlaygroundDownloadProgress {
  modelId: string;
  fileName: string;
  /** Position of the file being fetched, counted from 0. */
  fileIndex: number;
  fileCount: number;
  received: number;
  total: number;
}

/** `playground-download-done`. `error` is set when `status` is `error`. */
export interface PlaygroundDownloadDone {
  modelId: string;
  status: "done" | "error" | "cancelled";
  error?: string | null;
}

/** The Playground tool a model belongs to. Its files are fetched by the backend and shown in the Downloads drawer. */
export type PlaygroundModelKind = "image" | "upscale" | "speech" | "ocr";

/** The kind of a Playground model the app downloaded, as `list_playground_downloads` names it. */
export type PlaygroundDownloadKind = "image" | "stt" | "tts" | "audio" | "upscale";

/** A Playground model the app downloaded and kept on this device. `downloadedAt` is when its download finished. */
export interface PlaygroundDownloadRecord {
  kind: PlaygroundDownloadKind;
  modelId: string;
  name: string;
  downloadedAt: string;
}

/**
 * What a model row shows of its Playground download, read from the drawer's entry. A download that is
 * not running, failed or cancelled has no view (the row then shows the files on disk).
 */
export interface PlaygroundDownloadView {
  /** `downloading` covers the backend's import of an OCR model too, which the row shows as still running. */
  status: "downloading" | "cancelled" | "error";
  /** Whole-download percentage from the latest progress event. Null before the first one. */
  percent: number | null;
  /** The raw error of a failed download. The row shows the friendly text built from it. */
  error: string | null;
  /** The service the files come from, named in a failure message. */
  source: string;
}
