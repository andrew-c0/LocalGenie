/**
 * The first-model step of the setup guide: the recommended chat models, the file each one downloads, and the
 * state of each card. Pure rules; the page reads the Hugging Face data and the stores and passes them in.
 */

import type { GGUFGroup } from "../services/hubModels";
import type { DownloadItem, DownloadStatus } from "../stores/downloadStore";
import { formatBytes } from "./format";
import { shortModelKey } from "./modelKey";

export interface RecommendedModel {
  /** The Hugging Face repo, which is also the GenieX model name the download is imported under. */
  repoId: string;
  /** The name on the card. */
  name: string;
  /** One line on why it is on the list. */
  blurb: string;
}

/**
 * Four small chat models, smallest first, so a PC with little memory still has a first choice. The GGUF repos
 * from unsloth: the Qwen3.5 0.8B file is the one the GenieX runs were checked with (memories/repo/known-issues.md),
 * the Gemma 4 repos are the ones the chat and vision tests used, and Qwen3 4B is the Q4_K_M model the Playground
 * already fetches. The RAM verdict on each card says whether it fits this PC.
 */
export const RECOMMENDED_CHAT_MODELS: readonly RecommendedModel[] = [
  {
    repoId: "unsloth/Qwen3.5-0.8B-GGUF",
    name: "Qwen3.5 0.8B",
    blurb: "The smallest option: a quick first chat on almost any PC.",
  },
  {
    repoId: "unsloth/gemma-4-E2B-it-GGUF",
    name: "Gemma 4 E2B",
    blurb: "A small Gemma that also reads pictures. Its picture file is downloaded with it.",
  },
  {
    repoId: "unsloth/Qwen3-4B-GGUF",
    name: "Qwen3 4B",
    blurb: "A good balance of answer quality and speed.",
  },
  {
    repoId: "unsloth/gemma-4-E4B-it-GGUF",
    name: "Gemma 4 E4B",
    blurb: "The largest of the four: the best answers here, and the most memory.",
  },
];

/** The 4-bit precisions the setup downloads, best first. Q4_0 has the best NPU support (memories/repo/runtime-compatibility.md). */
const PREFERRED_PRECISIONS = ["Q4_0", "Q4_K_M"];

/**
 * The variant a setup download fetches: Q4_0, else Q4_K_M, else any other 4-bit file. Null when the repo has
 * no 4-bit file, so the card says so instead of guessing a file.
 */
export function pickSetupVariant(groups: readonly GGUFGroup[]): GGUFGroup | null {
  const precisionOf = (group: GGUFGroup) => group.main.precision.toUpperCase();
  for (const wanted of PREFERRED_PRECISIONS) {
    const hit = groups.find((group) => precisionOf(group) === wanted);
    if (hit) return hit;
  }
  return groups.find((group) => /^I?Q4/.test(precisionOf(group))) ?? null;
}

/** Whether an installed model name is this Hugging Face repo id, comparing short keys (with or without a precision suffix). Compares against a repo id; `isSameInstalledName` compares two installed names. */
export function isSameRepoModel(modelName: string, repoId: string): boolean {
  return shortModelKey(modelName) === shortModelKey(repoId);
}

/** Where one recommended model's card stands. */
export type SetupModelState =
  "available" | "queued" | "downloading" | "importing" | "failed" | "installed" | "loaded";

/**
 * The card state from what is known: loaded and installed win (a finished download shows as installed); a
 * running download shows its stage; a failed one offers the download again; otherwise it can be downloaded.
 */
export function setupModelState(input: {
  installed: boolean;
  loaded: boolean;
  downloadStatus: DownloadStatus | undefined;
}): SetupModelState {
  if (input.loaded) return "loaded";
  if (input.installed) return "installed";
  switch (input.downloadStatus) {
    case "queued":
      return "queued";
    case "downloading":
      return "downloading";
    case "importing":
      return "importing";
    case "error":
      return "failed";
    default:
      return "available";
  }
}

/** What a setup download's drawer entry is doing, in a line under its progress bar. */
export function setupProgressLabel(
  entry: Pick<DownloadItem, "status" | "received" | "total" | "importingProgress">,
): string {
  if (entry.status === "queued") return "Starting…";
  if (entry.status === "importing") return entry.importingProgress ?? "Importing…";
  const total = entry.total ? ` of ${formatBytes(entry.total)}` : "";
  return `Downloading ${formatBytes(entry.received)}${total}`;
}

/** The bytes a download fetches: the main file and its projector. Null when the main file's size is not known. */
export function setupDownloadBytes(group: GGUFGroup): number | null {
  if (group.main.size === undefined) return null;
  return group.sidecars.reduce((sum, sidecar) => sum + (sidecar.size ?? 0), group.main.size);
}

/** The download's progress in percent, or null while the total is unknown. */
export function setupDownloadPercent(received: number, total: number | null): number | null {
  if (total === null || total <= 0) return null;
  return Math.min(100, Math.round((received / total) * 100));
}

/** The installed model names that are not one of the recommended repos, for the "already installed" list. */
export function installedOutsideRecommended(
  installedNames: readonly string[],
  recommended: readonly RecommendedModel[],
): string[] {
  return installedNames.filter(
    (name) => !recommended.some((model) => isSameRepoModel(name, model.repoId)),
  );
}
