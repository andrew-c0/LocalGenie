import { useEffect } from "react";
import { usePlaygroundLocalDelete } from "../../../components/models/usePlaygroundLocalDelete";
import { usePlaygroundStoredCatalogs } from "../../../components/models/usePlaygroundStoredCatalogs";
import {
  downloadCatalogModel,
  toggleToolModel,
} from "../../../components/playground/playgroundSelection";
import { downloadSpeechHubRelease } from "../../../components/playground/speechHubModels";
import type { PlaygroundModelDelete } from "../../../components/playground/usePlaygroundModelDelete";
import {
  usePlaygroundDownload,
  usePlaygroundDownloadBusy,
} from "../../../hooks/usePlaygroundDownload";
import { routeById } from "../../../navigation/routeUtils";
import { useSpeechHubStore } from "../../../stores/speechHubStore";
import { useSpeechStore } from "../../../stores/speechStore";
import type { PlaygroundDownloadView, SpeechHubRelease } from "../../../types";
import { audioTaskUrl } from "../../../utils/audioTask";
import { downloadBlockedReason } from "../../../utils/modelActions";
import {
  collectInstalledPlaygroundModels,
  type PlaygroundLocalModel,
} from "../../../utils/playgroundLocalModels";
import { toolTargetOf } from "../../../utils/playgroundModelDetail";
import {
  type SpeechHubDetailStatus,
  type SpeechHubTool,
  speechHubCatalogWait,
  speechHubDetailStatusOf,
  speechHubModelIdOf,
  speechHubModelIdOfRelease,
  speechHubModelOf,
  speechHubToolInfoOf,
} from "../../../utils/speechHub";

/** What a sherpa-onnx release's page shows and does. */
export interface SpeechHubDetailView {
  status: SpeechHubDetailStatus;
  /** The release, or null while the list has no such asset. */
  release: SpeechHubRelease | null;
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
  /** Starts the download: the curated model's, or the asset's after it is listed. */
  startDownload: () => void;
  /** Selects the model in the Audio tool. Returns the address to open, or null when there is none. */
  openTool: () => string | null;
}

/**
 * The data of one sherpa-onnx release's page: the release from its tool's list (read once, through the store), its
 * model in the speech catalog (a curated one when the release names it), its download and its delete.
 */
export function useSpeechHubDetail(tool: SpeechHubTool, assetName: string): SpeechHubDetailView {
  const kind = speechHubToolInfoOf(tool).kind;
  const list = useSpeechHubStore((s) => s.lists[kind]);
  const load = useSpeechHubStore((s) => s.load);
  const loadIfNeeded = useSpeechHubStore((s) => s.loadIfNeeded);
  const { releases, error } = list;
  const stored = usePlaygroundStoredCatalogs();
  const isAnyDownloading = usePlaygroundDownloadBusy();

  useEffect(() => {
    loadIfNeeded(kind);
  }, [kind, loadIfNeeded]);

  const release = releases?.find((candidate) => candidate.assetName === assetName) ?? null;
  const model = release ? speechHubModelOf(release, stored.speech ?? []) : null;
  const download = usePlaygroundDownload(
    release ? speechHubModelIdOfRelease(release) : speechHubModelIdOf(assetName),
  );
  const installedModels = collectInstalledPlaygroundModels(stored);
  const installed = installedModels.find((local) => local.id === model?.id) ?? null;
  const deletion = usePlaygroundLocalDelete(installedModels);

  const catalogWait = release ? speechHubCatalogWait(release, model, stored.speech !== null) : null;
  const blocked =
    release?.unsupportedReason ??
    catalogWait ??
    downloadBlockedReason({
      cliLock: null,
      isDownloading: download?.status === "downloading",
      isAnotherDownloading: isAnyDownloading,
    });

  const startDownload = () => {
    if (!release) return;
    if (release.modelId === null) {
      void downloadSpeechHubRelease(release, kind);
    } else if (model) {
      downloadCatalogModel("speech", model);
    }
  };

  const openTool = (): string | null => {
    if (!model) return null;
    // Picks the model as a click in the selector does, and sets the Audio tool's task like the model's own page.
    toggleToolModel("playground-audio", model.id, false);
    const target = toolTargetOf({ kind: "speech", model });
    if (target.enhanceKind) useSpeechStore.getState().setEnhanceKind(target.enhanceKind);
    if (target.audioTask) return audioTaskUrl(target.audioTask);
    return routeById(target.toolId)?.path ?? null;
  };

  return {
    status: speechHubDetailStatusOf({
      hasRelease: release !== null,
      error,
      isListRead: releases !== null,
    }),
    release,
    error,
    retry: () => void load(kind, true),
    download,
    installed,
    deletion,
    downloadBlockedReason: blocked,
    startDownload,
    openTool,
  };
}
