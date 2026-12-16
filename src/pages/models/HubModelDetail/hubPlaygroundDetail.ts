import type {
  GGUFLoadAction,
  GGUFVariantState,
} from "../../../components/models/GGUFVariantList/GGUFVariantList";
import type { HubFileEntry, HubModel } from "../../../services/hubApi";
import type { GGUFGroup } from "../../../services/hubModels";
import type { ImageHubGroup } from "../../../utils/imageHub";

/**
 * The Playground tool a Hugging Face repo's page works for: OCR (the GenieX server runs it) or one of the image
 * tools (a GGUF file that stable-diffusion.cpp runs). Null on the Models page, where the GenieX models are shown.
 */
export type HubPlaygroundTarget = { kind: "ocr" } | { kind: "image"; group: ImageHubGroup };

/** What a repo's page knows: its model record and its top-level file names (each null while it is not read). */
export interface HubDetailInput {
  model: HubModel | null;
  filenames: string[] | null;
  /** Whether a GGUF file of the repo is downloaded or downloading as a GenieX model (the OCR and Models views). */
  installedStateOf: (group: GGUFGroup) => { downloaded: boolean; downloading: boolean };
}

/** What a repo's page shows and does in one Playground tool. */
export interface HubPlaygroundDetail {
  /** Why the repo cannot be used in this tool, or null. Shown as a notice row titled `reasonTitle`. */
  reason: string | null;
  reasonTitle: string;
  /** A download is being set up (the repo is listed for the tool first). */
  adding: boolean;
  /** Why downloads wait now (another Playground model is downloading), or null. */
  blockedReason: string | null;
  /** A short line under the variant picker, or null. */
  note: string | null;
  /** The variants the repo offers, from its file list. */
  variantsOf: (entries: HubFileEntry[]) => GGUFGroup[];
  /** One variant's state in this tool. */
  stateOf: (group: GGUFGroup) => GGUFVariantState;
  /** The action of a downloaded variant. */
  loadActionOf: (group: GGUFGroup) => GGUFLoadAction;
  /** Downloads one variant. */
  downloadVariant: (group: GGUFGroup) => void;
}
