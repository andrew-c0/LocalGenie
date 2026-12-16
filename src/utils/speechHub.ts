import type { SpeechHubKind, SpeechHubRelease, SpeechModel } from "../types";
import { formatBytes, formatCount, formatDay, formatWhole } from "./format";
import { type ModelListRowData, modelStates } from "./modelListRow";
import { recommendationDetail } from "./modelRecommendations";
import { withSupportReason } from "./playgroundHub";
import type { ToolFilter } from "./playgroundModelsCatalog";

/**
 * The sherpa-onnx speech models from its GitHub releases: one list per Playground tool that takes them (speech to
 * text, text to speech, and clean up or split). Pure: the store, the hooks and the components read it.
 */

/** The Playground tools whose models come from a sherpa-onnx release list. */
export const SPEECH_HUB_TOOLS = ["stt", "tts", "audioToAudio"] as const;

export type SpeechHubTool = (typeof SPEECH_HUB_TOOLS)[number];

/** True for a tool that lists sherpa-onnx release assets. */
export function isSpeechHubTool(tool: ToolFilter): tool is SpeechHubTool {
  return SPEECH_HUB_TOOLS.some((speechTool) => speechTool === tool);
}

/** What a tool's list shows and reads: its release kind, the release page and the one-line note above the list. */
export interface SpeechHubToolInfo {
  kind: SpeechHubKind;
  /** The release page the list reads, for "Open on GitHub". */
  releasesUrl: string;
  /** The one-line note above the list. */
  note: string;
}

const SPEECH_HUB_TOOL_INFO: Record<SpeechHubTool, SpeechHubToolInfo> = {
  stt: {
    kind: "stt",
    releasesUrl: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
    note: "Speech to text models from the sherpa-onnx releases on GitHub.",
  },
  tts: {
    kind: "tts",
    releasesUrl: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
    note: "Text to speech models from the sherpa-onnx releases on GitHub.",
  },
  audioToAudio: {
    kind: "audio",
    releasesUrl: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/speech-enhancement-models",
    note: "Clean up and split models from the sherpa-onnx releases on GitHub.",
  },
};

/** The list's facts for one tool: its release kind, release page and note. */
export function speechHubToolInfoOf(tool: SpeechHubTool): SpeechHubToolInfo {
  return SPEECH_HUB_TOOL_INFO[tool];
}

/** The Hugging Face view of the Playground models page on a speech tool's tab (its URL, kept in the page's params). */
export function speechHubViewPathOf(tool: SpeechHubTool): string {
  return `/models/playground?source=huggingface&tool=${tool}`;
}

/** The subtitle of the Playground models page on a speech tab, which names no Hugging Face. */
export const SPEECH_TOOLS_SUBTITLE =
  "The speech models for the Playground: the recommended ones, or the models of the sherpa-onnx releases on GitHub.";

/** Rows shown per page; "Load more" adds one page. */
export const SPEECH_HUB_PAGE_SIZE = 30;

export type SpeechHubSort = "downloads" | "newest" | "size";

export const SPEECH_HUB_SORT_OPTIONS: { value: SpeechHubSort; label: string }[] = [
  { value: "downloads", label: "Most downloads" },
  { value: "newest", label: "Newest" },
  { value: "size", label: "Size" },
];

export const DEFAULT_SPEECH_HUB_SORT: SpeechHubSort = "downloads";

/** The engine's name for the user, or "Unknown engine" for an asset that names none. */
export function speechHubEngineLabel(release: Pick<SpeechHubRelease, "engineLabel">): string {
  return release.engineLabel ?? "Unknown engine";
}

const HUB_MODEL_PREFIX = "hub:";

/** The id of a speech model added from a release asset: `hub:<asset>`. */
export function speechHubModelIdOf(assetName: string): string {
  return `${HUB_MODEL_PREFIX}${assetName}`;
}

/** True for a speech model added from the releases. A curated model is tested; an added one is not. */
export function isHubSpeechModel(model: Pick<SpeechModel, "tested">): boolean {
  return !model.tested;
}

/**
 * A speech model the Recommended list shows: a curated one, and an added one while it downloads or once it is
 * downloaded. The rest of the added ones stay in the Hugging Face view.
 */
export function isListedSpeechModel(
  model: Pick<SpeechModel, "id" | "tested" | "downloaded">,
  downloadingIds: ReadonlySet<string>,
): boolean {
  return !isHubSpeechModel(model) || model.downloaded || downloadingIds.has(model.id);
}

/** A speech model the tool selector offers: a curated one, or an added one once it is downloaded. */
export function isSelectableSpeechModel(
  model: Pick<SpeechModel, "tested" | "downloaded">,
): boolean {
  return !isHubSpeechModel(model) || model.downloaded;
}

/**
 * The model id a release acts on: the curated model's id when the release is one, else the `hub:` id the add call
 * gives. The download, the catalog entry and the drawer all use this id.
 */
export function speechHubModelIdOfRelease(
  release: Pick<SpeechHubRelease, "assetName" | "modelId">,
): string {
  return release.modelId ?? speechHubModelIdOf(release.assetName);
}

/** The catalog model a release stands for, or null while it is not in the catalog (an added one not yet listed). */
export function speechHubModelOf(
  release: Pick<SpeechHubRelease, "assetName" | "modelId">,
  models: readonly SpeechModel[],
): SpeechModel | null {
  const id = speechHubModelIdOfRelease(release);
  return models.find((model) => model.id === id) ?? null;
}

/** A release's download state: installed from the catalog, and downloading in the running Playground downloads. */
export interface SpeechHubState {
  installed: boolean;
  downloading: boolean;
}

export function speechHubStateOf(
  release: Pick<SpeechHubRelease, "assetName" | "modelId">,
  models: readonly SpeechModel[],
  activeModelIds: ReadonlySet<string>,
): SpeechHubState {
  return {
    installed: speechHubModelOf(release, models)?.downloaded ?? false,
    downloading: activeModelIds.has(speechHubModelIdOfRelease(release)),
  };
}

/** The releases whose name or asset name holds the search text, ignoring case. A blank search keeps them all. */
export function filterSpeechHubReleases(
  releases: readonly SpeechHubRelease[],
  query: string,
): SpeechHubRelease[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...releases];
  return releases.filter(
    (release) =>
      release.name.toLowerCase().includes(needle) ||
      release.assetName.toLowerCase().includes(needle),
  );
}

/** A date as milliseconds, or 0 when it is missing or invalid (such an asset sorts last among its group). */
function timeOf(iso: string): number {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? 0 : time;
}

const COMPARE_BY: Record<SpeechHubSort, (a: SpeechHubRelease, b: SpeechHubRelease) => number> = {
  downloads: (a, b) => b.downloadCount - a.downloadCount,
  newest: (a, b) => timeOf(b.updatedAt) - timeOf(a.updatedAt),
  size: (a, b) => a.sizeBytes - b.sizeBytes,
};

/**
 * The releases in sort order, with every supported one before every unsupported one. Within each group the sort
 * applies, and equal rows keep the order of the list.
 */
export function sortSpeechHubReleases(
  releases: readonly SpeechHubRelease[],
  sort: SpeechHubSort,
): SpeechHubRelease[] {
  const compare = COMPARE_BY[sort];
  return [...releases].sort(
    (a, b) =>
      Number(a.unsupportedReason !== null) - Number(b.unsupportedReason !== null) || compare(a, b),
  );
}

/** The list the browser shows before paging: the search applied, then the sort. */
export function shapeSpeechHubReleases(
  releases: readonly SpeechHubRelease[],
  options: { query: string; sort: SpeechHubSort },
): SpeechHubRelease[] {
  return sortSpeechHubReleases(filterSpeechHubReleases(releases, options.query), options.sort);
}

/** The facts of a release's row: size, engine and downloads, on one line. */
export function speechHubRowFacts(release: SpeechHubRelease): string {
  return recommendationDetail([
    formatBytes(release.sizeBytes),
    speechHubEngineLabel(release),
    `${formatCount(release.downloadCount)} downloads`,
  ]);
}

/**
 * A release's list row: its name and facts, its download state, and the reason it cannot run (first in the facts,
 * the row greyed). The row is built by the shared row type, so it looks like the Hugging Face rows.
 */
export function speechHubRowData(
  release: SpeechHubRelease,
  state: SpeechHubState,
): ModelListRowData {
  const row: ModelListRowData = {
    name: release.name,
    capabilityBadges: [],
    facts: speechHubRowFacts(release),
    states: modelStates({ installed: state.installed, downloading: state.downloading }),
  };
  return withSupportReason(row, release.unsupportedReason);
}

/** One line of the detail page's facts: a label and its text. */
export interface SpeechHubFact {
  label: string;
  value: string;
}

/** The facts of a release's detail page, as text. The source link is added by the page. */
export function speechHubFactsOf(release: SpeechHubRelease): SpeechHubFact[] {
  return [
    { label: "Engine", value: speechHubEngineLabel(release) },
    { label: "Size", value: formatBytes(release.sizeBytes) },
    { label: "Updated", value: formatDay(release.updatedAt) ?? "Unknown" },
    { label: "Downloads", value: formatWhole(release.downloadCount) },
  ];
}

/** Where a release's page stands: its list is loading, failed to read, has no such asset, or the page is ready. */
export type SpeechHubDetailStatus = "loading" | "error" | "notFound" | "ready";

/**
 * The page's status: ready once the release is in the list; an error while the list failed to read; loading until the
 * list has been read once; not found when the list was read and has no such asset.
 */
export function speechHubDetailStatusOf(input: {
  hasRelease: boolean;
  error: string | null;
  isListRead: boolean;
}): SpeechHubDetailStatus {
  if (input.hasRelease) return "ready";
  if (input.error !== null) return "error";
  return input.isListRead ? "notFound" : "loading";
}

/**
 * Why a curated release cannot download yet, for its catalog entry: the catalog is still being read, or it does not
 * list the model. Null when the release is an asset (it is listed by its download) or the model is there.
 */
export function speechHubCatalogWait(
  release: Pick<SpeechHubRelease, "modelId">,
  model: SpeechModel | null,
  isCatalogRead: boolean,
): string | null {
  if (release.modelId === null || model !== null) return null;
  return isCatalogRead
    ? "This model is not in the Playground catalog."
    : "The speech models are still being read.";
}
