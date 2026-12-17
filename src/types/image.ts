import type { PlaygroundModelLinks } from "./playground";

// Playground image tools: text to image, image to image, image models and their jobs.

/** One file of an image model, as listed by `playground_image_models`. */
export interface ImageModelFile {
  fileName: string;
  sizeBytes: number;
  present: boolean;
  /** The Hugging Face repo id the file comes from. */
  source: string;
}

/** A width and height in pixels. */
export interface ImageSize {
  width: number;
  height: number;
}

/** Starting values of the text-to-image form for one model. */
export interface ImageModelDefaults extends ImageSize {
  steps: number;
  cfgScale: number;
}

/**
 * How an image model uses an input picture. `init` re-draws it (strength applies), `reference` edits
 * it from an instruction, `none` takes no picture (text to image only).
 */
export type ImageInputKind = "none" | "init" | "reference";

/** An image model the Playground can download and run. */
export interface ImageModel {
  id: string;
  name: string;
  description: string;
  license: string;
  licenseUrl: string;
  links: PlaygroundModelLinks;
  /** Size of all the model's files, in bytes. */
  totalBytes: number;
  downloaded: boolean;
  files: ImageModelFile[];
  defaults: ImageModelDefaults;
  /** False when the model ignores a negative prompt. The field is then disabled. */
  supportsNegativePrompt: boolean;
  /** False when the model fixes its CFG scale at `defaults.cfgScale`. The field is then disabled. */
  cfgAdjustable: boolean;
  /** Whether the model takes an input picture. Only `init` and `reference` models are listed for image to image. */
  imageInput: ImageInputKind;
  /** The Hugging Face repo a model added from the Hub comes from (`hub:<repo>:<file>`); null for a curated model. */
  repo: string | null;
  /** True for a curated model the app has run and checked; false for one added from Hugging Face. */
  tested: boolean;
}

/** A Hugging Face model family the Playground can set up from one GGUF file, named by its `base_model` tag. */
export type ImageHubFamily =
  | "flux1Schnell"
  | "flux1Dev"
  | "flux2Klein4b"
  | "flux2Klein9b"
  | "zImageTurbo"
  | "sd15"
  | "sd15Turbo"
  | "sdxl"
  | "sdxlTurbo";

/** Request for `playground_add_image_hub_model`: one GGUF file of a Hugging Face repo, with its family and size in bytes. */
export interface ImageHubModelRequest {
  repo: string;
  fileName: string;
  sizeBytes: number;
  family: ImageHubFamily;
}

/** Request for `playground_generate_image`. A `seed` of -1 asks for a random seed. `device` is left out for auto. `inputPath` is set for image to image; `strength` only for `init` models. */
export interface ImageGenerateRequest {
  jobId: string;
  modelId: string;
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  steps: number;
  cfgScale: number;
  seed: number;
  device?: string;
  inputPath?: string;
  strength?: number;
}

/** Stages of one generation, in the order they run. `sampling` is the only stage with a known length. */
export type ImagePhase = "loading" | "encoding" | "sampling" | "decoding" | "saving";

/** `playground-image-progress`. `step` counts finished steps out of `steps`, during `sampling`. */
export interface PlaygroundImageProgress {
  jobId: string;
  phase: ImagePhase;
  step: number;
  steps: number;
  /** Measured time per sampling step, or null until one step has finished. */
  secondsPerStep: number | null;
  message: string;
}

/** `playground-image-done`. `path` is set when the image was saved; `error` when it failed. `seed` is the seed used, also for a random one. */
export interface PlaygroundImageDone {
  jobId: string;
  status: "done" | "error" | "cancelled";
  path?: string | null;
  error?: string | null;
  seed: number;
  seconds: number | null;
  /** Size of an upscaled picture, set only on a finished upscale job. */
  width?: number;
  height?: number;
}

/** The text-to-image form. Kept in the Playground store between visits. Width and height are always valid sizes. */
export interface ImageForm {
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  cfgScale: number;
  /** When true the seed is sent as -1 and the field is ignored. */
  randomSeed: boolean;
  seed: number;
  /** "auto" for the runtime default, else a `PlaygroundDevice` name. */
  device: string;
}

/** `generate` is text to image and image to image; `upscale` is Image upscaling. Each tab shows only its own kind. */
export type ImageJobKind = "generate" | "upscale";

/** A generation running now. Starts in the `loading` phase; `step` is 0 until the first sampling step. */
export interface ImageJob {
  jobId: string;
  kind: ImageJobKind;
  modelId: string;
  /** The form's compute choice when the job started: "auto" or a device name. */
  device: string;
  /** The picture the job edits, or null for text to image. */
  inputPath: string | null;
  startedAt: number;
  phase: ImagePhase;
  step: number;
  steps: number;
  secondsPerStep: number | null;
}

/** The last generation that ended, kept until the next one starts. `seed` is null when the job never started. `device` is the job's compute choice; `inputPath` is the picture it edited, or null for text to image. */
export interface ImageResult {
  jobId: string;
  kind: ImageJobKind;
  status: "done" | "error" | "cancelled";
  path: string | null;
  error: string | null;
  seed: number | null;
  seconds: number | null;
  device: string;
  inputPath: string | null;
}

/** What the backend reports for a generation, before the store adds the job's device and input. */
export type ImageOutcome = Omit<ImageResult, "kind" | "device" | "inputPath">;

/** The picture an image to image job edits. `sourceSize` is its pixel size, known once its preview has loaded. */
export interface InputImage {
  path: string;
  name: string;
  sourceSize: ImageSize | null;
}
