import type { PlaygroundModelLinks } from "./playground";

// Playground image upscaling: models and the upscale request.

/** An upscaling model the Playground can download and run (CPU only), from `playground_upscale_models`. */
export interface UpscaleModel {
  id: string;
  name: string;
  description: string;
  license: string;
  licenseUrl: string;
  links: PlaygroundModelLinks;
  sizeBytes: number;
  downloaded: boolean;
  /** What the model suits, e.g. "Illustrations and anime". */
  bestFor: string;
  /** True for a curated model the app has run and checked; false for one added from the Hugging Face repo. */
  tested: boolean;
  /** The model's GGUF file name in its repo, e.g. `RealESRGAN_x4plus.gguf`. */
  fileName: string;
}

/**
 * One upscaling model file of the Hugging Face repo `wbruna/upscalers-sdcpp-gguf`, from `playground_upscale_hub_models`.
 * `modelId` is the id the model has once it is added. `unsupportedReason` is set for a file the app cannot run: it is
 * listed greyed out and cannot be downloaded. `scale` is null when the file name names none.
 */
export interface UpscaleHubModel {
  fileName: string;
  name: string;
  sizeBytes: number;
  scale: number | null;
  license: string | null;
  /** The page of the model the repo file was made from, or null when the repo names none. */
  originalUrl: string | null;
  unsupportedReason: string | null;
  modelId: string;
}

/** Request for `playground_add_upscale_hub_model`: one repo file, with its size in bytes. */
export interface UpscaleHubModelRequest {
  fileName: string;
  sizeBytes: number;
}

/** Request for `playground_upscale_image`. The result arrives as `playground-image-done`. */
export interface UpscaleRequest {
  jobId: string;
  modelId: string;
  inputPath: string;
}
