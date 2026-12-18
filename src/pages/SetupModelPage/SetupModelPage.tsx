import { Button } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { SetupInstalledModels } from "../../components/setup/SetupInstalledModels/SetupInstalledModels";
import { SetupModelCard } from "../../components/setup/SetupModelCard/SetupModelCard";
import { SetupPageFrame } from "../../components/setup/SetupPageFrame/SetupPageFrame";
import { Flex } from "../../components/ui/Flex/Flex";
import { RetryBlock } from "../../components/ui/RetryBlock/RetryBlock";
import { SkeletonRows } from "../../components/ui/Skeletons/SkeletonRows";
import { Meta } from "../../components/ui/Typography/Typography";
import { useCliLock } from "../../hooks/useCliLock";
import { useSystemMemory } from "../../hooks/useSystemMemory";
import type { SetupModelInfo } from "../../services/setup";
import { useDownloadStore } from "../../stores/downloadStore";
import { useModelStore } from "../../stores/modelStore";
import { cardRamVerdictFromBytes } from "../../utils/cardRam";
import { networkErrorMessage, SERVICE_NAMES } from "../../utils/networkError";
import {
  installedOutsideRecommended,
  isSameRepoModel,
  RECOMMENDED_CHAT_MODELS,
  type RecommendedModel,
  setupDownloadBytes,
  setupDownloadPercent,
  setupModelState,
  setupProgressLabel,
} from "../../utils/setupModels";
import { useRecommendedModels } from "./useRecommendedModels";
import { useSetupModelLoad } from "./useSetupModelLoad";

/** Why Download is off for a model: the CLI is missing, or the repo has no 4-bit file the setup can fetch. */
function downloadLockOf(info: SetupModelInfo, cliLock: string | null): string | null {
  if (cliLock) return cliLock;
  return info.variant ? null : "This repo has no 4-bit file the setup can download.";
}

/**
 * The third step: a short list of small chat models that fit this PC, each with its size and RAM verdict. Download
 * queues the file in the Downloads drawer (the same path as the Hugging Face page) and the card shows its progress;
 * once installed, Load activates it. Finish is always enabled, so the step never holds the guide up.
 */
export default function SetupModelPage() {
  const navigate = useNavigate();
  const recommended = useRecommendedModels();
  const load = useSetupModelLoad();
  const cliLock = useCliLock();
  const models = useModelStore((s) => s.models);
  const activeModelId = useModelStore((s) => s.activeModelId);
  const downloads = useDownloadStore((s) => s.downloads);
  const memory = useSystemMemory();

  const installedNames = models.map((m) => m.name);
  const otherInstalled = installedOutsideRecommended(installedNames, RECOMMENDED_CHAT_MODELS);

  const downloadOf = (repoId: string) => downloads.find((d) => d.id === repoId);

  const startDownload = (info: SetupModelInfo) => {
    if (!info.variant) return;
    useDownloadStore.getState().enqueue({
      repoId: info.repoId,
      main: info.variant.main,
      sidecars: info.variant.sidecars,
      facets: info.facets,
    });
  };

  const renderCard = (meta: RecommendedModel, info: SetupModelInfo) => {
    const entry = downloadOf(meta.repoId);
    const installedName =
      models.find((m) => isSameRepoModel(m.name, meta.repoId))?.name ?? meta.repoId;
    const bytes = info.variant ? setupDownloadBytes(info.variant) : null;
    const loadingHere = load.loadingName !== null && isSameRepoModel(load.loadingName, meta.repoId);
    const loadFailure =
      load.failure && isSameRepoModel(load.failure.name, meta.repoId) ? load.failure.message : null;
    const downloadFailure =
      entry?.status === "error"
        ? networkErrorMessage(entry.error, SERVICE_NAMES.huggingFace)
        : null;

    return (
      <SetupModelCard
        key={meta.repoId}
        name={meta.name}
        blurb={meta.blurb}
        variantLabel={info.variant ? info.variant.main.precision : null}
        bytes={bytes}
        verdict={cardRamVerdictFromBytes(bytes, memory)}
        state={setupModelState({
          installed: models.some((m) => isSameRepoModel(m.name, meta.repoId)),
          loaded: activeModelId !== null && isSameRepoModel(activeModelId, meta.repoId),
          downloadStatus: entry?.status,
        })}
        percent={entry ? setupDownloadPercent(entry.received, entry.total) : null}
        progressText={entry ? setupProgressLabel(entry) : null}
        error={loadFailure ?? downloadFailure}
        downloadLock={downloadLockOf(info, cliLock)}
        loadLock={cliLock}
        loading={loadingHere}
        busy={load.loadingName !== null}
        onDownload={() => startDownload(info)}
        onLoad={() => load.load(installedName)}
      />
    );
  };

  return (
    <SetupPageFrame
      title="Choose a first model"
      subtitle="Download one of these small chat models and load it. Each card shows whether it fits this PC's memory. You can also finish now and get models later from the Models page."
    >
      {cliLock && (
        <Flex align="center" gap="s" wrap>
          <Meta>Downloading and loading a model need the chat engine.</Meta>
          <Button appearance="subtle" onClick={() => navigate("/setup/runtime")}>
            Back to the engines step
          </Button>
        </Flex>
      )}

      {recommended.status === "loading" && <SkeletonRows count={4} variant="card" />}
      {recommended.status === "error" && (
        <RetryBlock
          error={recommended.error}
          subject={SERVICE_NAMES.huggingFace}
          onRetry={recommended.retry}
        />
      )}
      {recommended.status === "ready" && recommended.data && (
        <Flex direction="column" gap="s">
          {RECOMMENDED_CHAT_MODELS.flatMap((meta) => {
            const info = recommended.data?.find((d) => d.repoId === meta.repoId);
            return info ? [renderCard(meta, info)] : [];
          })}
        </Flex>
      )}

      <SetupInstalledModels
        names={otherInstalled}
        loadingName={load.loadingName}
        activeModelId={activeModelId}
        loadLock={cliLock}
        onLoad={load.load}
      />
    </SetupPageFrame>
  );
}
