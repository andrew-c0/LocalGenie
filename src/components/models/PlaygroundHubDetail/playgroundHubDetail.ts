import type { PlaygroundDownloadView } from "../../../types";
import type { HubDetailStatus } from "../../../utils/hubList";
import type { PlaygroundLocalModel } from "../../../utils/playgroundLocalModels";
import type { PlaygroundModelDelete } from "../../playground/usePlaygroundModelDelete";
import type { ModelFact } from "../ModelFacts/ModelFacts";

/** The fields every Playground hub item (a sherpa-onnx release, an upscaling repo file) has, and its page shows. */
export interface PlaygroundHubItem {
  name: string;
  sizeBytes: number;
  unsupportedReason: string | null;
}

/** What a hub item's page reads from its data hook: the item, its download, its installed copy and its delete. */
export interface PlaygroundHubDetailView<T extends PlaygroundHubItem> {
  status: HubDetailStatus;
  /** The item, or null while the list has no such item. */
  item: T | null;
  /** Why the list did not read, or null. */
  error: string | null;
  retry: () => void;
  /** The model's Playground download while it runs, or null. */
  download: PlaygroundDownloadView | null;
  /** The installed copy of the model, for delete, or null when it is not installed. */
  installed: PlaygroundLocalModel | null;
  deletion: PlaygroundModelDelete<PlaygroundLocalModel>;
  /** Why a download cannot start now, or null when it can. */
  downloadBlockedReason: string | null;
  /** Starts the download of the item. */
  startDownload: () => void;
  /** Selects the model in its Playground tool. Returns the address to open, or null when there is none. */
  openTool: () => string | null;
}

/** The parts of a hub item's page that differ between the hubs: its labels, its source and its facts. */
export interface PlaygroundHubKind<T extends PlaygroundHubItem> {
  /** The page title while it loads or fails, e.g. "Speech model". */
  title: string;
  /** The subtitle while the list is read. */
  loadingSubtitle: string;
  /** The service the list is read from. Try again names it. */
  subject: string;
  /** The message when the list has no such item. */
  notListedMessage: string;
  /** Where "Back to these models" goes. */
  backPath: string;
  /** The title of the Playground tool the item runs in. */
  toolTitle: string;
  /** The subtitle of a listed item's page. */
  subtitle: string;
  /** The file the item is, as the Files section lists it. */
  fileNameOf: (item: T) => string;
  /** Where the item's files come from, as the Files section links them. */
  source: { label: string; url: string };
  /** The menu's first entry: opens the item's source page. */
  openSource: { label: string; open: () => void };
  /** The item's facts, shown after the install state. */
  factsOf: (item: T) => ModelFact[];
  /**
   * Whether a failed refresh of the list shows above the page while the item stays on it. The upscaling page shows
   * it; the speech page does not.
   */
  showListError: boolean;
}
