import { useEffect } from "react";
import type { PlaygroundHubDetailView } from "../../../components/models/PlaygroundHubDetail/playgroundHubDetail";
import { usePlaygroundLocalDelete } from "../../../components/models/usePlaygroundLocalDelete";
import { usePlaygroundStoredCatalogs } from "../../../components/models/usePlaygroundStoredCatalogs";
import {
  downloadCatalogModel,
  toggleToolModel,
} from "../../../components/playground/playgroundSelection";
import { downloadSpeechHubRelease } from "../../../components/playground/speechHubModels";
import {
  usePlaygroundDownload,
  usePlaygroundDownloadBusy,
} from "../../../hooks/usePlaygroundDownload";
import { routeById } from "../../../navigation/routeUtils";
import { useSpeechHubStore } from "../../../stores/speechHubStore";
import { useSpeechStore } from "../../../stores/speechStore";
import type { SpeechHubRelease } from "../../../types";
import { audioTaskUrl } from "../../../utils/audioTask";
import { hubDetailStatusOf } from "../../../utils/hubList";
import { downloadBlockedReason } from "../../../utils/modelActions";
import { collectInstalledPlaygroundModels } from "../../../utils/playgroundLocalModels";
import { toolTargetOf } from "../../../utils/playgroundModelDetail";
import {
  type SpeechHubTool,
  speechHubCatalogWait,
  speechHubModelIdOf,
  speechHubModelIdOfRelease,
  speechHubModelOf,
  speechHubToolInfoOf,
} from "../../../utils/speechHub";

/**
 * The data of one sherpa-onnx release's page: the release from its tool's list (read once, through the store), its
 * model in the speech catalog (a curated one when the release names it), its download and its delete.
 */
export function useSpeechHubDetail(
  tool: SpeechHubTool,
  assetName: string,
): PlaygroundHubDetailView<SpeechHubRelease> {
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
    status: hubDetailStatusOf({
      hasItem: release !== null,
      error,
      isListRead: releases !== null,
    }),
    item: release,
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
