import type { AihubCatalogEntry } from "../services/aihub";
import type { DbDownloadedModel } from "../services/database";
import type { SystemMemoryInfo } from "../services/system";
import type { ModelInfo } from "../types";
import { aihubCapabilityBadges, aihubContextLength, humanLabel } from "./aihub";
import { type CardRamVerdict, cardRamVerdict, cardRamVerdictFromBytes } from "./cardRam";
import { formatContextLength } from "./format";
import {
  type HubCapabilitySource,
  inferredCapabilities,
  inferredCapabilityBadges,
} from "./hubCapabilities";
import {
  facetSummaryFromModel,
  formatParamCount,
  type HubFacetSource,
  parseFacets,
  sizeLabelOf,
  taskLabel,
} from "./hubModelInfo";
import type { CapabilityBadge } from "./modelCapabilities";
import { storedRamLabel, storedRamOfRow } from "./modelRam";
import { recommendationDetail } from "./modelRecommendations";
import { diskSizeOf } from "./modelSize";
import type { CatalogModelRow } from "./playgroundModelsCatalog";

/** The states a model row can show, each one a small coloured icon. */
type ModelRowStateKind = "loaded" | "installed" | "downloading" | "gated" | "ramFit" | "device";

/** One state of a row: its kind, the words of its tooltip, and the RAM level for a RAM fit state. */
export interface ModelRowState {
  kind: ModelRowStateKind;
  label: string;
  level?: CardRamVerdict["level"];
}

/** What one row of a model list shows. Every list builds this and renders it with `ModelListRow`. */
export interface ModelListRowData {
  name: string;
  capabilityBadges: CapabilityBadge[];
  /** The facts joined on one line, in order. Empty when there are none. */
  facts: string;
  states: ModelRowState[];
  /** The model cannot be used here (its reason is first in the facts). The row is greyed out. */
  unavailable?: boolean;
}

/** The RAM verdict a row can show: a fit level with its words, or only the words (a stored estimate). */
interface RamStateInput {
  label: string;
  level?: CardRamVerdict["level"];
}

/** The flags of a row's states. Each one is on only when it applies. */
interface ModelStateFlags {
  loaded?: boolean;
  installed?: boolean;
  downloading?: boolean;
  gated?: boolean;
  ram?: RamStateInput | null;
}

/**
 * The states of a row in their display order: loaded, downloading, installed, gated, then the RAM fit.
 * Each one that applies is listed once.
 */
export function modelStates(flags: ModelStateFlags): ModelRowState[] {
  const states: ModelRowState[] = [];
  if (flags.loaded) states.push({ kind: "loaded", label: "Loaded on the GenieX server" });
  if (flags.downloading) states.push({ kind: "downloading", label: "Downloading" });
  if (flags.installed) states.push({ kind: "installed", label: "Installed on this device" });
  if (flags.gated) {
    states.push({ kind: "gated", label: "Gated: access must be requested on Hugging Face" });
  }
  if (flags.ram) {
    states.push({ kind: "ramFit", label: flags.ram.label, level: flags.ram.level });
  }
  return states;
}

/** The colour tone of a state's icon. Colour is never the only sign: each kind also has its own glyph. */
type ModelStateTone = "green" | "blue" | "amber" | "red" | "neutral";

/** The tone of a RAM fit by its level; a RAM figure with no level (a stored estimate) is neutral. */
const RAM_TONE: Record<CardRamVerdict["level"] | "unknown", ModelStateTone> = {
  fits: "green",
  tight: "amber",
  no: "red",
  unknown: "neutral",
};

/** The tone of a state: green for loaded, installed and fits; amber for gated and tight; red for may not fit. */
export function stateToneOf(state: ModelRowState): ModelStateTone {
  switch (state.kind) {
    case "loaded":
    case "device":
      return "green";
    case "installed":
    case "downloading":
      return "blue";
    case "gated":
      return "amber";
    case "ramFit":
      return RAM_TONE[state.level ?? "unknown"];
  }
}

/** Whether two installed model names are the same model: equal, or one is the other with a `:` precision suffix (`org/repo:Q4_K_M`). Compares two installed names; `isSameRepoModel` compares one against a repo id. */
export function isSameInstalledName(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}:`) || b.startsWith(`${a}:`);
}

/** Whether a loaded-model name (the server's list) is the model with this name. */
export function isLoadedModel(loadedNames: string[], name: string): boolean {
  return loadedNames.some((loaded) => isSameInstalledName(loaded, name));
}

/** The Hub fields a browse row reads. A Hub list row and a search result both carry them. */
type HubRowSource = HubFacetSource &
  HubCapabilitySource & {
    id: string;
    gated?: boolean | string;
    gguf?: { context_length?: number };
  };

/** What a row is told about the model besides its data: loaded, downloading or installed on this device. */
interface RowFlags {
  loaded?: boolean;
  downloading?: boolean;
  installed?: boolean;
}

/** A Hugging Face model (a browse row or a search result). */
export function hubRowData(
  model: HubRowSource,
  memory: SystemMemoryInfo | null,
  flags: RowFlags = {},
): ModelListRowData {
  const facets = facetSummaryFromModel(model);
  const quant = facets.quantBits.length > 0 ? `${facets.quantBits.join(" / ")}-bit` : null;
  return {
    name: model.id,
    capabilityBadges: inferredCapabilityBadges(inferredCapabilities(model)),
    facts: recommendationDetail([
      facets.task ? taskLabel(facets.task) : null,
      sizeLabelOf(facets),
      quant,
      formatContextLength(model.gguf?.context_length),
      facets.license,
    ]),
    states: modelStates({
      ...flags,
      gated: Boolean(model.gated),
      ram: cardRamVerdict(facets.paramCount, memory),
    }),
  };
}

/** An AI Hub catalog entry. The catalog has no download state, so only its RAM fit can show. */
export function aihubRowData(
  entry: AihubCatalogEntry,
  memory: SystemMemoryInfo | null,
): ModelListRowData {
  const summary = entry.summary;
  const context = aihubContextLength(summary?.contextLengths ?? null);
  return {
    name: entry.displayName,
    capabilityBadges: aihubCapabilityBadges(summary),
    facts: recommendationDetail([
      entry.useCase ? humanLabel(entry.useCase) : null,
      summary?.quantization,
      formatContextLength(context),
    ]),
    states: modelStates({ ram: cardRamVerdictFromBytes(summary?.modelSizeBytes, memory) }),
  };
}

/**
 * An installed GenieX model. The stored row supplies the facets, the precision and the RAM figure; a row
 * from before those were kept shows only what it has. The capability icons come from the model's scan.
 */
export function localRowData(
  model: ModelInfo,
  stored: DbDownloadedModel | undefined,
  capabilityBadges: CapabilityBadge[],
  flags: RowFlags = {},
): ModelListRowData {
  const facets = parseFacets(stored?.facets);
  const ram = stored ? storedRamOfRow(stored) : null;
  const params =
    (facets ? sizeLabelOf(facets) : null) ??
    (stored?.param_count ? formatParamCount(stored.param_count) : null);
  const precision =
    stored?.precision ?? (model.precisions.length > 0 ? model.precisions.join(" / ") : null);
  return {
    name: model.name,
    capabilityBadges,
    facts: recommendationDetail([
      facets?.task ? taskLabel(facets.task) : null,
      params,
      precision,
      diskSizeOf(model.size),
    ]),
    states: modelStates({
      loaded: flags.loaded,
      downloading: flags.downloading,
      ram: ram ? { label: storedRamLabel(ram) } : null,
    }),
  };
}

/** A curated Playground model. Its download and installed state come from the catalog and the download. */
export function playgroundRowData(
  row: CatalogModelRow,
  flags: { downloading?: boolean } = {},
): ModelListRowData {
  return {
    name: row.name,
    capabilityBadges: [],
    facts: recommendationDetail([row.sizeLabel, row.languagesLabel, row.bestFor, row.license]),
    states: modelStates({ installed: row.installed, downloading: flags.downloading }),
  };
}
