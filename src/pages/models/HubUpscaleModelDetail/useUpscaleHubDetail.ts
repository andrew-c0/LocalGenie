import { useEffect } from "react";
import { usePlaygroundLocalDelete } from "../../../components/models/usePlaygroundLocalDelete";
import { usePlaygroundStoredCatalogs } from "../../../components/models/usePlaygroundStoredCatalogs";
import { toggleToolModel } from "../../../components/playground/playgroundSelection";
import { downloadUpscaleHubModel } from "../../../components/playground/upscaleHubModels";
import type { PlaygroundModelDelete } from "../../../components/playground/usePlaygroundModelDelete";
import {
  usePlaygroundDownload,
  usePlaygroundDownloadBusy,
} from "../../../hooks/usePlaygroundDownload";
import { routeById } from "../../../navigation/routeUtils";
import { useUpscaleHubStore } from "../../../stores/upscaleHubStore";
import type { PlaygroundDownloadView, UpscaleHubModel } from "../../../types";
import { type HubDetailStatus, hubDetailStatusOf } from "../../../utils/hubList";
import { downloadBlockedReason } from "../../../utils/modelActions";
import {
  collectInstalledPlaygroundModels,
  type PlaygroundLocalModel,
} from "../../../utils/playgroundLocalModels";
import {
  isHubUpscaleModel,
  upscaleHubModelFromCatalog,
  upscaleHubModelOf,
} from "../../../utils/upscaleHub";

/** What a repo file's page shows and does. */
export interface UpscaleHubDetailView {
  status: HubDetailStatus;
  /** The repo file, or null while the list has no such file. */
  model: UpscaleHubModel | null;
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
  /** Starts the download: the catalog's, or the file's after it is listed. */
  startDownload: () => void;
  /** Selects the model in the upscaling tool. Returns the address to open, or null when there is none. */
  openTool: () => string | null;
}

/**
 * The data of one repo file's page: the file from the list (read once, through the store), its model in the upscaling
 * catalog, its download and its delete.
 */
export function useUpscaleHubDetail(fileName: string): UpscaleHubDetailView {
  const items = useUpscaleHubStore((s) => s.items);
  const error = useUpscaleHubStore((s) => s.error);
  const load = useUpscaleHubStore((s) => s.load);
  const loadIfNeeded = useUpscaleHubStore((s) => s.loadIfNeeded);
  const stored = usePlaygroundStoredCatalogs();
  const isAnyDownloading = usePlaygroundDownloadBusy();

  useEffect(() => {
    loadIfNeeded();
  }, [loadIfNeeded]);

  const listed = items?.find((candidate) => candidate.fileName === fileName) ?? null;
  // An installed added file still opens while the list cannot be read: its page is built from the catalog entry.
  const catalogEntry =
    stored.upscale?.find(
      (candidate) => isHubUpscaleModel(candidate) && candidate.fileName === fileName,
    ) ?? null;
  const model =
    listed ?? (catalogEntry?.downloaded ? upscaleHubModelFromCatalog(catalogEntry) : null);
  // A file with no entry has no download, so the empty id matches nothing.
  const download = usePlaygroundDownload(model?.modelId ?? "");
  const catalogModel = model ? upscaleHubModelOf(model, stored.upscale ?? []) : null;
  const installedModels = collectInstalledPlaygroundModels(stored);
  const installed =
    catalogModel === null
      ? null
      : (installedModels.find((local) => local.id === catalogModel.id) ?? null);
  const deletion = usePlaygroundLocalDelete(installedModels);

  const blocked =
    model?.unsupportedReason ??
    downloadBlockedReason({
      cliLock: null,
      isDownloading: download?.status === "downloading",
      isAnotherDownloading: isAnyDownloading,
    });

  const openTool = (): string | null => {
    if (!catalogModel) return null;
    // Picks the model as a click in the selector does.
    toggleToolModel("playground-image-upscaling", catalogModel.id, false);
    return routeById("playground-image-upscaling")?.path ?? null;
  };

  return {
    status: hubDetailStatusOf({
      hasItem: model !== null,
      error,
      isListRead: items !== null,
    }),
    model,
    error,
    retry: () => void load(true),
    download,
    installed,
    deletion,
    downloadBlockedReason: blocked,
    startDownload: () => {
      if (model) void downloadUpscaleHubModel(model);
    },
    openTool,
  };
}
