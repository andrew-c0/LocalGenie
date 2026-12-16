import type { HubModel } from "../services/hubApi";
import type { HubBrowseOptions } from "../stores/hubBrowseStore";
import type { OcrModel } from "../types";
import { parseGGUFFilename } from "./gguf";
import type { ModelListRowData } from "./modelListRow";
import { recommendationDetail } from "./modelRecommendations";

/** The Hugging Face pipeline of an OCR model: a vision-language model that reads a picture as text. */
export const OCR_HUB_PIPELINE = "image-text-to-text";

/** The browse of Hugging Face OCR models: GGUF repos of that pipeline, searched for "ocr" while the search is empty. */
export const OCR_HUB_BROWSE_OPTIONS: HubBrowseOptions = {
  defaultSearch: "ocr",
  fixedTags: [OCR_HUB_PIPELINE],
  withSiblings: true,
};

/** The id prefix of an OCR model added from Hugging Face: `hub:<owner/name>`. */
const HUB_OCR_PREFIX = "hub:";

/** The reason a Hugging Face repo cannot be downloaded for OCR. */
export const NEEDS_ACCESS_REASON = "Needs access approval on Hugging Face";
export const NO_PROJECTOR_REASON = "No vision projector file";

/** The address of a Hugging Face repo's OCR detail page. The repo is encoded, so its slash stays in one segment. */
export function ocrHubPathOf(repo: string): string {
  return `/models/playground/ocr/hub/${encodeURIComponent(repo)}`;
}

/** True for the id of an OCR model added from Hugging Face. */
export function isHubOcrId(id: string): boolean {
  return id.startsWith(HUB_OCR_PREFIX);
}

/** True when a top-level file name is a vision projector (mmproj GGUF). */
function isProjectorFile(filename: string): boolean {
  return parseGGUFFilename(filename)?.sidecar === "mmproj";
}

/**
 * Why a repo cannot run as an OCR model, or null when it can (or when it is not known yet). `filenames`
 * are the repo's top-level files; null means the list is not read yet, so the projector is not judged.
 */
export function ocrSupportReason(input: {
  gated: boolean;
  filenames: string[] | null;
}): string | null {
  if (input.gated) return NEEDS_ACCESS_REASON;
  if (input.filenames && !input.filenames.some(isProjectorFile)) return NO_PROJECTOR_REASON;
  return null;
}

/** The OCR support reason of a Hub model from its list entry. A list without its files is not judged for the projector. */
export function hubModelOcrSupport(model: HubModel): string | null {
  return ocrSupportReason({
    gated: Boolean(model.gated),
    filenames: model.siblings ? model.siblings.map((sibling) => sibling.rfilename) : null,
  });
}

/**
 * A Hub model's row for the OCR list: the Hugging Face row with the reason it cannot run, at the front of
 * its facts and the row greyed. An unsupported row keeps its place and can still be opened to read why.
 */
export function ocrHubRowData(model: HubModel, row: ModelListRowData): ModelListRowData {
  const reason = hubModelOcrSupport(model);
  if (!reason) return row;
  return { ...row, facts: recommendationDetail([reason, row.facts]), unavailable: true };
}

/** The Hugging Face repos the OCR catalog already lists (curated or added). Empty while the catalog is not read. */
export function listedOcrRepos(models: OcrModel[] | null): Set<string> {
  return new Set((models ?? []).map((model) => model.repo));
}
