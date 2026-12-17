import type { UpscaleHubModel, UpscaleModel } from "../types";
import { formatBytes } from "./format";
import { HUB_PAGE_SIZE } from "./hubList";
import { type ModelListRowData, modelStates } from "./modelListRow";
import { recommendationDetail } from "./modelRecommendations";
import { hubPlaygroundPathOf, withSupportReason } from "./playgroundHub";

/**
 * The upscaling models of the Hugging Face repo `wbruna/upscalers-sdcpp-gguf`: the list's note, sort and paging, the
 * rows and the detail facts, and which added models the Recommended view, the selector and the pickers show. Pure;
 * the store, the hooks and the components read it.
 */

export const UPSCALE_HUB_REPO = "wbruna/upscalers-sdcpp-gguf";

export const UPSCALE_HUB_URL = `https://huggingface.co/${UPSCALE_HUB_REPO}`;

/** The one-line note above the list. */
export const UPSCALE_HUB_NOTE = `Upscaling models from the Hugging Face repo ${UPSCALE_HUB_REPO}.`;

/** Rows shown per page; "Load more" adds one page. */
export const UPSCALE_HUB_PAGE_SIZE = HUB_PAGE_SIZE;

export type UpscaleHubSort = "name" | "size" | "scale";

export const UPSCALE_HUB_SORT_OPTIONS: { value: UpscaleHubSort; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "size", label: "Size" },
  { value: "scale", label: "Scale" },
];

export const DEFAULT_UPSCALE_HUB_SORT: UpscaleHubSort = "name";

/** True for a model added from the Hugging Face repo. A curated model is tested; an added one is not. */
export function isHubUpscaleModel(model: Pick<UpscaleModel, "tested">): boolean {
  return !model.tested;
}

/**
 * An upscaling model the Recommended view lists. An added one is listed while it is downloaded or downloading; the
 * rest of the added ones stay in the Hugging Face view.
 */
export function isListedUpscaleModel(
  model: Pick<UpscaleModel, "id" | "tested" | "downloaded">,
  downloadingIds: ReadonlySet<string>,
): boolean {
  return !isHubUpscaleModel(model) || model.downloaded || downloadingIds.has(model.id);
}

/** An upscaling model the selector and the pickers offer: a curated one, or an added one once it is downloaded. */
export function isSelectableUpscaleModel(
  model: Pick<UpscaleModel, "tested" | "downloaded">,
): boolean {
  return !isHubUpscaleModel(model) || model.downloaded;
}

/** The scale as the list shows it, e.g. "4x", or null when the file name names none. */
export function upscaleScaleLabel(scale: number | null): string | null {
  return scale === null ? null : `${scale}x`;
}

/** The models whose name or file name holds the search text, ignoring case. A blank search keeps them all. */
export function filterUpscaleHubModels(
  models: readonly UpscaleHubModel[],
  query: string,
): UpscaleHubModel[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...models];
  return models.filter(
    (model) =>
      model.name.toLowerCase().includes(needle) || model.fileName.toLowerCase().includes(needle),
  );
}

const COMPARE_BY: Record<UpscaleHubSort, (a: UpscaleHubModel, b: UpscaleHubModel) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  size: (a, b) => a.sizeBytes - b.sizeBytes,
  // The highest scale first; a file that names no scale comes after the ones that do.
  scale: (a, b) => (b.scale ?? 0) - (a.scale ?? 0),
};

/**
 * The models in sort order, with every supported one before every unsupported one. Within each group the sort
 * applies, and equal rows keep the order of the list.
 */
export function sortUpscaleHubModels(
  models: readonly UpscaleHubModel[],
  sort: UpscaleHubSort,
): UpscaleHubModel[] {
  const compare = COMPARE_BY[sort];
  return [...models].sort(
    (a, b) =>
      Number(a.unsupportedReason !== null) - Number(b.unsupportedReason !== null) || compare(a, b),
  );
}

/** The list the browser shows before paging: the search applied, then the sort. */
export function shapeUpscaleHubModels(
  models: readonly UpscaleHubModel[],
  options: { query: string; sort: UpscaleHubSort },
): UpscaleHubModel[] {
  return sortUpscaleHubModels(filterUpscaleHubModels(models, options.query), options.sort);
}

/** The address of a repo file's detail page in the upscale tool. */
export function upscaleHubPathOf(fileName: string): string {
  return hubPlaygroundPathOf("upscale", fileName);
}

/** A repo file's download state: installed from the catalog, and downloading in the running Playground downloads. */
export interface UpscaleHubState {
  installed: boolean;
  downloading: boolean;
}

/**
 * The facts of an added file from its catalog entry, for a file the list does not show (offline, or the list has not
 * read yet). The scale and the original page are not in the catalog, so they stay empty.
 */
export function upscaleHubModelFromCatalog(model: UpscaleModel): UpscaleHubModel {
  return {
    fileName: model.fileName,
    name: model.name,
    sizeBytes: model.sizeBytes,
    scale: null,
    license: model.license || null,
    originalUrl: null,
    unsupportedReason: null,
    modelId: model.id,
  };
}

/** The catalog model a repo file stands for, or null while the catalog does not list it. */
export function upscaleHubModelOf(
  model: Pick<UpscaleHubModel, "modelId">,
  models: readonly UpscaleModel[],
): UpscaleModel | null {
  return models.find((candidate) => candidate.id === model.modelId) ?? null;
}

export function upscaleHubStateOf(
  model: Pick<UpscaleHubModel, "modelId">,
  models: readonly UpscaleModel[],
  activeModelIds: ReadonlySet<string>,
): UpscaleHubState {
  return {
    installed: upscaleHubModelOf(model, models)?.downloaded ?? false,
    downloading: activeModelIds.has(model.modelId),
  };
}

/** The facts of a row: size, scale and licence, on one line. */
function upscaleHubRowFacts(model: UpscaleHubModel): string {
  return recommendationDetail([
    formatBytes(model.sizeBytes),
    upscaleScaleLabel(model.scale),
    model.license,
  ]);
}

/**
 * A repo file's list row. The row is built by the shared row type, so it looks like the other Playground rows. A
 * file the app cannot run is greyed, with its reason first in the facts.
 */
export function upscaleHubRowData(
  model: UpscaleHubModel,
  state: UpscaleHubState,
): ModelListRowData {
  const row: ModelListRowData = {
    name: model.name,
    capabilityBadges: [],
    facts: upscaleHubRowFacts(model),
    states: modelStates({ installed: state.installed, downloading: state.downloading }),
  };
  return withSupportReason(row, model.unsupportedReason);
}

/** One line of the detail page's facts: a label and its text. */
interface UpscaleHubFact {
  label: string;
  value: string;
}

/** The facts of a repo file's detail page, as text. The links are added by the page. */
export function upscaleHubFactsOf(model: UpscaleHubModel): UpscaleHubFact[] {
  return [
    { label: "Scale", value: upscaleScaleLabel(model.scale) ?? "Unknown" },
    { label: "Size", value: formatBytes(model.sizeBytes) },
    { label: "License", value: model.license ?? "Unknown" },
  ];
}
