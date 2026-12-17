import { useEffect } from "react";
import type { PlaygroundHubDetailView } from "../../../components/models/PlaygroundHubDetail/playgroundHubDetail";
import { usePlaygroundLocalDelete } from "../../../components/models/usePlaygroundLocalDelete";
import { usePlaygroundStoredCatalogs } from "../../../components/models/usePlaygroundStoredCatalogs";
import { toggleToolModel } from "../../../components/playground/playgroundSelection";
import { downloadUpscaleHubModel } from "../../../components/playground/upscaleHubModels";
import {
  usePlaygroundDownload,
  usePlaygroundDownloadBusy,
} from "../../../hooks/usePlaygroundDownload";
import { routeById } from "../../../navigation/routeUtils";
import { useUpscaleHubStore } from "../../../stores/upscaleHubStore";
import type { UpscaleHubModel } from "../../../types";
import { hubDetailStatusOf } from "../../../utils/hubList";
import { downloadBlockedReason } from "../../../utils/modelActions";
import { collectInstalledPlaygroundModels } from "../../../utils/playgroundLocalModels";
import {
  isHubUpscaleModel,
  upscaleHubModelFromCatalog,
  upscaleHubModelOf,
} from "../../../utils/upscaleHub";

/**
 * The data of one repo file's page: the file from the list (read once, through the store), its model in the upscaling
 * catalog, its download and its delete.
 */
export function useUpscaleHubDetail(fileName: string): PlaygroundHubDetailView<UpscaleHubModel> {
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
    item: model,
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
