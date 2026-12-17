import type { GenerationSettings } from "./settings";

// Installed models: the model list, load parameters, compute targets and downloaded-model metadata.

export interface ModelInfo {
  name: string;
  size: string;
  source: "hf" | "aihub" | "docker" | "localfs";
  precisions: string[];
}

/**
 * Model load parameters. Sent with the warmup and with every chat request; the server reloads the
 * model when they change, so a model is always used with the parameters it was loaded with.
 */
export interface ModelLoadParams {
  nctx?: number;
  ngl?: number;
  /** NPU, GPU, CPU, or an explicit device list. */
  compute?: string;
  /** HTP power mode, for example "burst". Empty means the server default. */
  powerMode?: string;
  /** Speculative decoding type (llama.cpp only). Empty means off. */
  specType?: string;
  specDraftModel?: string;
  specNMax?: number;
  specNMin?: number;
  specPMin?: number;
}

/** Everything saved for one model in `model_settings`. */
export type ModelLoadSettings = Omit<ModelLoadParams, "compute">;

export type StoredModelSettings = GenerationSettings & ModelLoadSettings;

export type ComputeTarget = "npu" | "gpu" | "cpu";

/** Extra metadata for a downloaded model, persisted in the local DB. */
export interface DownloadedModelMeta {
  precision?: string;
  contextSize?: number;
  paramCount?: number;
  repoUrl?: string;
  modelCard?: string;
  /** Facet summary as JSON text (see utils/hubModelInfo). */
  facets?: string;
}
