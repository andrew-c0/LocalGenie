import type { HubFileEntry, HubModel } from "../services/hubApi";
import type { GGUFFile, GGUFGroup } from "../services/hubModels";
import type { HubBrowseOptions } from "../stores/hubBrowseStore";
import type { ImageHubFamily, ImageModel } from "../types";
import { type GGUFParseResult, parseGGUFFilename } from "./gguf";
import { type ModelListRowData, modelStates } from "./modelListRow";
import { type HubTool, NEEDS_ACCESS_REASON, withSupportReason } from "./playgroundHub";

/**
 * Hugging Face models for the two image tools (text to image, image to image): the family a repo is set up as,
 * the GGUF files it offers, and the state of its rows. Pure; the stores and components read it.
 */

/** The image tools whose Hugging Face view lists GGUF repos. */
export type ImageHubGroup = Extract<HubTool, "imageGeneration" | "imageToImage">;

/** The Hugging Face pipeline each image tool lists. */
const IMAGE_HUB_PIPELINE: Record<ImageHubGroup, string> = {
  imageGeneration: "text-to-image",
  imageToImage: "image-to-image",
};

/** The browse of one image tool's repos: GGUF repos of its pipeline, sorted by downloads, with no default search. */
export function imageHubBrowseOptions(group: ImageHubGroup): HubBrowseOptions {
  return { fixedTags: [IMAGE_HUB_PIPELINE[group]], withSiblings: true };
}

/** The reasons a repo or one of its files cannot be used. */
export const FAMILY_NOT_SUPPORTED_REASON = "Model family not supported yet";
export const NO_GGUF_REASON = "No GGUF model file";
export const PARTIAL_MODEL_REASON = "Only part of the model is in this file";
/** Shown on the detail page when a family's downloads are set up with other shared files. */
export const SHARED_FILES_NOTE =
  "Also downloads the family's shared files, kept once for every model that uses them.";

/** The base model repo of each supported family, in lower case. The repo is matched by id, never by name. */
const FAMILY_BY_BASE_MODEL = new Map<string, ImageHubFamily>([
  ["black-forest-labs/flux.1-schnell", "flux1Schnell"],
  ["black-forest-labs/flux.1-dev", "flux1Dev"],
  ["black-forest-labs/flux.2-klein-4b", "flux2Klein4b"],
  ["black-forest-labs/flux.2-klein-9b", "flux2Klein9b"],
  ["tongyi-mai/z-image-turbo", "zImageTurbo"],
  ["stable-diffusion-v1-5/stable-diffusion-v1-5", "sd15"],
  ["runwayml/stable-diffusion-v1-5", "sd15"],
  ["stabilityai/sd-turbo", "sd15Turbo"],
  ["stabilityai/stable-diffusion-xl-base-1.0", "sdxl"],
  ["stabilityai/sdxl-turbo", "sdxlTurbo"],
]);

const BASE_MODEL_TAG = "base_model:";
const QUANTIZED_BASE_MODEL_TAG = "quantized:";

/**
 * The family a repo is set up as, from its `base_model:` tags (and `base_model:quantized:`). The first tag that names a
 * supported base model decides; null when none does, so the repo is not offered.
 */
export function imageHubFamilyOf(tags: readonly string[]): ImageHubFamily | null {
  for (const tag of tags) {
    if (!tag.startsWith(BASE_MODEL_TAG)) continue;
    const rest = tag.slice(BASE_MODEL_TAG.length);
    const repo = rest.startsWith(QUANTIZED_BASE_MODEL_TAG)
      ? rest.slice(QUANTIZED_BASE_MODEL_TAG.length)
      : rest;
    const family = FAMILY_BY_BASE_MODEL.get(repo.toLowerCase());
    if (family) return family;
  }
  return null;
}

/**
 * The parse of a top-level GGUF file that is one whole model: not a split shard and not a projector or draft
 * (mmproj, MTP, DFlash). Null for any other file.
 */
function wholeModelParse(filename: string): GGUFParseResult | null {
  const parsed = parseGGUFFilename(filename);
  return parsed && !parsed.sidecar && !parsed.shard ? parsed : null;
}

/**
 * Why a repo cannot be set up for an image tool, or null when it can (or when the file list is not read yet, so
 * the GGUF file is not judged). Gated first, since access must be requested before anything else.
 */
export function imageHubSupportReason(input: {
  gated: boolean;
  tags: readonly string[];
  filenames: string[] | null;
}): string | null {
  if (input.gated) return NEEDS_ACCESS_REASON;
  if (!imageHubFamilyOf(input.tags)) return FAMILY_NOT_SUPPORTED_REASON;
  if (input.filenames && !input.filenames.some((name) => wholeModelParse(name) !== null)) {
    return NO_GGUF_REASON;
  }
  return null;
}

/**
 * The GGUF files of a repo offered as quants, smallest first. Shards, projectors and drafts are not offered. A file
 * whose name names no precision is offered as "unknown".
 */
export function imageHubVariantsOf(entries: HubFileEntry[]): GGUFGroup[] {
  const groups = entries.flatMap((entry): GGUFGroup[] => {
    const parsed = entry.type === "file" ? wholeModelParse(entry.path) : null;
    if (!parsed) return [];
    const main: GGUFFile = {
      filename: entry.path,
      precision: parsed.encoding ?? "unknown",
      sizeLabel: parsed.sizeLabel,
      shard: null,
      size: entry.size,
    };
    return [{ main, sidecars: [] }];
  });
  return groups.sort((a, b) => (a.main.size ?? 0) - (b.main.size ?? 0));
}

const GIB = 1024 ** 3;

/**
 * The smallest size of a whole checkpoint, per family. Only the Stable Diffusion families have one: a smaller file
 * holds part of the model.
 */
const FULL_CHECKPOINT_MIN_BYTES: Partial<Record<ImageHubFamily, number>> = {
  sd15: 1.5 * GIB,
  sd15Turbo: 1.5 * GIB,
  sdxl: 3.5 * GIB,
  sdxlTurbo: 3.5 * GIB,
};

/** Why one GGUF file of a repo cannot be downloaded for its family, or null. A file of unknown size is not judged. */
export function imageHubVariantReason(
  family: ImageHubFamily | null,
  sizeBytes: number | undefined,
): string | null {
  if (!family || sizeBytes === undefined) return null;
  const minBytes = FULL_CHECKPOINT_MIN_BYTES[family];
  return minBytes !== undefined && sizeBytes < minBytes ? PARTIAL_MODEL_REASON : null;
}

const HUB_MODEL_PREFIX = "hub:";

/** The Playground id of a Hugging Face GGUF file: `hub:<repo>:<file>`. The repo and the file may hold colons and slashes. */
export function imageHubModelIdOf(repo: string, fileName: string): string {
  return `${HUB_MODEL_PREFIX}${repo}:${fileName}`;
}

/** The Hugging Face repo a `hub:<repo>:<file>` id belongs to, or null for any other id. The file is the part after the last colon. */
export function imageHubRepoOf(modelId: string): string | null {
  if (!modelId.startsWith(HUB_MODEL_PREFIX)) return null;
  const rest = modelId.slice(HUB_MODEL_PREFIX.length);
  const cut = rest.lastIndexOf(":");
  return cut > 0 ? rest.slice(0, cut) : null;
}

/** True for a model added from Hugging Face. A curated model is tested; an added one is not. */
export function isHubImageModel(model: Pick<ImageModel, "tested">): boolean {
  return !model.tested;
}

/** The download state of a Hugging Face repo across its GGUF files. */
export interface ImageRepoState {
  /** One of its files is downloaded. */
  installed: boolean;
  /** One of its files is downloading. */
  downloading: boolean;
}

/**
 * The state of a repo from the image catalog and the running Playground downloads. A GenieX install is not
 * counted: an image file is not a GenieX model.
 */
export function imageRepoStateOf(
  repo: string,
  models: readonly ImageModel[],
  activeModelIds: ReadonlySet<string>,
): ImageRepoState {
  return {
    installed: models.some((model) => model.downloaded && model.repo === repo),
    downloading: [...activeModelIds].some((id) => imageHubRepoOf(id) === repo),
  };
}

/**
 * A Hugging Face repo's row in an image tool's list: its state from the image catalog (not the GenieX models), its
 * support reason, and the RAM fit the shared row already computed.
 */
export function imageHubRowData(
  model: HubModel,
  row: ModelListRowData,
  state: ImageRepoState,
): ModelListRowData {
  const gated = Boolean(model.gated);
  const ram = row.states.find((candidate) => candidate.kind === "ramFit");
  const withState: ModelListRowData = {
    ...row,
    states: modelStates({
      installed: state.installed,
      downloading: state.downloading,
      gated,
      ram: ram ? { label: ram.label, level: ram.level } : null,
    }),
  };
  return withSupportReason(
    withState,
    imageHubSupportReason({
      gated,
      tags: model.tags ?? [],
      filenames: model.siblings ? model.siblings.map((sibling) => sibling.rfilename) : null,
    }),
  );
}

/** One GGUF file's state in an image tool: downloaded, downloading, and why it cannot be downloaded (null when it can). */
export interface ImageHubVariantState {
  downloaded: boolean;
  downloading: boolean;
  unavailable: string | null;
}

/**
 * The state of one GGUF file of a repo in an image tool. A downloaded file stays usable whatever the repo says; any
 * other file is unavailable for the repo's reason, or for its own size under its family.
 */
export function imageHubVariantStateOf(input: {
  repo: string;
  fileName: string;
  sizeBytes: number | undefined;
  family: ImageHubFamily | null;
  repoReason: string | null;
  models: readonly ImageModel[];
  activeModelIds: ReadonlySet<string>;
}): ImageHubVariantState {
  const modelId = imageHubModelIdOf(input.repo, input.fileName);
  const downloaded = input.models.some((model) => model.id === modelId && model.downloaded);
  const unavailable = input.repoReason ?? imageHubVariantReason(input.family, input.sizeBytes);
  return {
    downloaded,
    downloading: input.activeModelIds.has(modelId),
    unavailable: downloaded ? null : unavailable,
  };
}
