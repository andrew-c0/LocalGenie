import type { HubFacetSummary } from "../utils/hubModelInfo";
import { facetSummaryFromModel } from "../utils/hubModelInfo";
import { GENIEX_RUNTIME_ID } from "../utils/runtimeSpecifics";
import type { FirstRunFacts } from "../utils/setupFirstRun";
import { pickSetupVariant } from "../utils/setupModels";
import * as db from "./database";
import { getHubModel, listHubModelFiles } from "./hubApi";
import { convertToGGUFFiles, type GGUFGroup, groupGGUFFiles } from "./hubModels";
import { listRuntimes } from "./runtimes";

/** The preference that records the first-run setup as done. */
export const SETUP_COMPLETED_KEY = "setup_completed";

/** The saved setup preference: null when it was never written. */
export async function readSetupCompleted(): Promise<boolean | null> {
  const saved = await db.getPreference<unknown>(SETUP_COMPLETED_KEY);
  if (saved === null) return null;
  return saved === true;
}

/** Records the setup as done, so it does not open at the next start. */
export async function markSetupCompleted(): Promise<void> {
  await db.setPreference(SETUP_COMPLETED_KEY, true, "boolean");
}

/** What the startup check needs: the saved preference, whether GenieX is installed, and whether a model is downloaded. */
export async function readFirstRunFacts(): Promise<FirstRunFacts> {
  const [completed, runtimes, downloaded] = await Promise.all([
    readSetupCompleted(),
    listRuntimes(),
    db.listDownloadedModels(),
  ]);
  const geniex = runtimes.find((runtime) => runtime.id === GENIEX_RUNTIME_ID);
  return {
    completed,
    geniexInstalled: geniex?.installedVersion != null,
    chatModelDownloaded: downloaded.length > 0,
  };
}

/** One recommended model as the setup card needs it: its 4-bit file, if the repo has one, and its facets. */
export interface SetupModelInfo {
  repoId: string;
  /** The file a download fetches, or null when the repo has no 4-bit GGUF. */
  variant: GGUFGroup | null;
  /** The repo's facets, stored with the model when it is downloaded. */
  facets: HubFacetSummary;
}

/** Reads one recommended model's details and file list from Hugging Face. Rejects when either read fails. */
export async function fetchSetupModel(repoId: string): Promise<SetupModelInfo> {
  const [model, entries] = await Promise.all([getHubModel(repoId), listHubModelFiles(repoId)]);
  const groups = groupGGUFFiles(convertToGGUFFiles(entries));
  return { repoId, variant: pickSetupVariant(groups), facets: facetSummaryFromModel(model) };
}
