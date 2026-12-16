import { DeleteRegular, OpenRegular, WarningRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CapabilitiesSection } from "../../../components/models/CapabilitiesSection";
import { GGUFVariantList } from "../../../components/models/GGUFVariantList/GGUFVariantList";
import { ModelCardPanel } from "../../../components/models/ModelCardPanel/ModelCardPanel";
import { ModelDetailActions } from "../../../components/models/ModelDetailActions/ModelDetailActions";
import { ModelDetailLayout } from "../../../components/models/ModelDetailLayout";
import { ModelFacts } from "../../../components/models/ModelFacts/ModelFacts";
import { ModelFilesSection } from "../../../components/models/ModelFilesSection/ModelFilesSection";
import { ModelSpecSection } from "../../../components/models/ModelSpecSection/ModelSpecSection";
import { openHubModelPage } from "../../../components/models/openHubModelPage";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog/ConfirmDialog";
import type { ItemRowMenuItem } from "../../../components/ui/ItemRowMenu/ItemRowMenu";
import { MarkdownContent } from "../../../components/ui/MarkdownContent/MarkdownContent";
import { RetryBlock } from "../../../components/ui/RetryBlock/RetryBlock";
import { SettingsRowCard } from "../../../components/ui/SettingsRowCard/SettingsRowCard";
import { SkeletonBlock } from "../../../components/ui/Skeletons/SkeletonBlock";
import { SkeletonLines } from "../../../components/ui/Skeletons/SkeletonLines";
import { SkeletonRows } from "../../../components/ui/Skeletons/SkeletonRows";
import { StateBlock } from "../../../components/ui/StateBlock/StateBlock";
import type { AsyncData } from "../../../hooks/useAsyncData";
import { useCliLock } from "../../../hooks/useCliLock";
import { useModelCapabilityBadges } from "../../../hooks/useModelCapabilityBadges";
import { useSystemMemory } from "../../../hooks/useSystemMemory";
import * as db from "../../../services/database";
import * as geniex from "../../../services/geniex";
import {
  estimateModelBytes,
  type HubFileEntry,
  precisionInfo,
  ramFitForBytes,
} from "../../../services/hubApi";
import type { GGUFGroup } from "../../../services/hubModels";
import { isDownloadActive, useDownloadStore } from "../../../stores/downloadStore";
import { useModelStore } from "../../../stores/modelStore";
import { cardRamVerdict } from "../../../utils/cardRam";
import { errorMessage } from "../../../utils/errorMessage";
import { formatBytes } from "../../../utils/format";
import { inferredCapabilities, inferredCapabilityBadges } from "../../../utils/hubCapabilities";
import { facetFactsOf } from "../../../utils/hubFacts";
import { facetSummaryFromModel, parseFacets } from "../../../utils/hubModelInfo";
import { stripFrontMatter } from "../../../utils/modelCard";
import { removeInstalledCopy } from "../../../utils/modelRemoval";
import { fitCell, hubSpecCells, installedSpecCells } from "../../../utils/modelSpecs";
import { useDownloadedPrecisions, useHubModelData, useStoredModelRow } from "../useHubModelDetail";
import type { HubPlaygroundTarget } from "./hubPlaygroundDetail";
import { useHubPlaygroundDetail } from "./useHubPlaygroundDetail";

/** The names of a repo's top-level files, or null while the file list is not read. */
function fileNamesOf(entries: HubFileEntry[] | null): string[] | null {
  return entries ? entries.filter((f) => f.type === "file").map((f) => f.path) : null;
}

/** The README panel's body: the installed model's stored card, or the Hub README with its own loading and retry. */
function readmeBody(
  repoId: string,
  isLocal: boolean,
  localCard: string | null,
  readme: AsyncData<string | null>,
): ReactNode {
  if (isLocal) {
    return localCard ? (
      <MarkdownContent allowHtml repoId={repoId}>
        {stripFrontMatter(localCard)}
      </MarkdownContent>
    ) : undefined;
  }
  if (readme.status === "loading") return <SkeletonLines lines={6} />;
  if (readme.status === "error") {
    return (
      <RetryBlock compact error={readme.error} subject="Hugging Face" onRetry={readme.retry} />
    );
  }
  // A repo with no README (404) is ready with no content: the panel says there is no card.
  return readme.data ? (
    <MarkdownContent allowHtml repoId={repoId}>
      {stripFrontMatter(readme.data)}
    </MarkdownContent>
  ) : undefined;
}

interface Props {
  /** Viewing a locally installed model (DB-backed). The route decides: `/models/local/:repoId` is true. */
  isLocal: boolean;
  /** The Playground context: a Hugging Face repo opened from the Playground models page. Its downloads run there. */
  playground?: HubPlaygroundTarget;
}

export default function HubModelDetail({ isLocal, playground }: Props) {
  const { repoId = "" } = useParams<{ repoId: string }>();
  const navigate = useNavigate();
  const setSelectorOpen = useModelStore((s) => s.setSelectorOpen);
  const { model, localCard, status, error, retry, files, readme, ggufGroups } = useHubModelData(
    repoId,
    isLocal,
  );
  const downloadedPrecisions = useDownloadedPrecisions(repoId);
  const storedRow = useStoredModelRow(repoId, isLocal);
  // Confirmed capabilities come from the stored scan, which only an installed model has.
  const confirmedBadges = useModelCapabilityBadges(isLocal ? repoId : null);
  const systemMemory = useSystemMemory();
  const isDownloading = useDownloadStore((s) =>
    s.downloads.some((d) => d.id === repoId && isDownloadActive(d.status)),
  );
  const activeFilename = useDownloadStore(
    (s) =>
      s.downloads.find((d) => d.id === repoId && isDownloadActive(d.status))?.variant?.main
        .filename ?? null,
  );
  /** A variant as the GenieX models show it: downloaded when its precision is imported, downloading when it is pulled. */
  const installedStateOf = (group: GGUFGroup) => ({
    downloaded: downloadedPrecisions.has(group.main.precision ?? ""),
    downloading: activeFilename === group.main.filename,
  });
  const playgroundDetail = useHubPlaygroundDetail(repoId, playground ?? null, {
    model,
    filenames: fileNamesOf(files.data),
    installedStateOf,
  });
  /** Load, delete and download need the GenieX CLI. Its reason is the tooltip while the CLI is missing. */
  const cliLock = useCliLock();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!model) return;
    try {
      await geniex.removeModel(model.id);
      await db.deleteDownloadedModel(repoId);
      try {
        const updated = await geniex.listModels();
        useModelStore.getState().setModels(updated);
      } catch {
        // ignore
      }
      navigate("/models/local");
    } catch (err) {
      setDeleteError(String(err));
    } finally {
      setConfirmDelete(null);
    }
  };

  if (status === "loading") {
    // An installed model is read from the local database, so the loading text names no cloud service.
    if (isLocal) {
      return (
        <ModelDetailLayout title={repoId}>
          <StateBlock icon="⏳" message={`Loading ${repoId}…`} />
        </ModelDetailLayout>
      );
    }
    return (
      <ModelDetailLayout
        title={repoId}
        subtitle="Fetching model metadata and files from Hugging Face."
      >
        <SkeletonBlock height={64} />
        <SkeletonRows count={3} variant="row" />
      </ModelDetailLayout>
    );
  }

  if (!isLocal && status === "error") {
    return (
      <ModelDetailLayout title={repoId} subtitle="This model could not be displayed.">
        <RetryBlock error={error} subject="Hugging Face" onRetry={retry} />
      </ModelDetailLayout>
    );
  }

  if (status === "error" || deleteError || !model) {
    return (
      <ModelDetailLayout title={repoId} subtitle="This model could not be displayed.">
        <StateBlock icon="⚠️" message={deleteError ?? errorMessage(error, "Model not found.")} />
      </ModelDetailLayout>
    );
  }

  const fileRows = (files.data ?? []).map((f) => ({
    key: f.path,
    name: `${f.type === "directory" ? "📁" : "📄"} ${f.path}`,
    sizeLabel: formatBytes(f.size),
  }));

  const paramsCount = model?.safetensors?.parameters ?? null;
  // GGUF files have actual size — compute RAM fit directly from file size (with overhead for KV cache/activations)
  const estimateRamFitFromFileSize = (fileSize: number) => {
    if (!fileSize || !systemMemory) return null;
    const neededBytes = Math.round(fileSize * 1.15);
    return ramFitForBytes(neededBytes, systemMemory);
  };
  const estimateMemoryRequirement = (bits: number | null) => {
    if (paramsCount == null || bits == null) return null;
    const neededBytes = estimateModelBytes(paramsCount, bits);
    if (!neededBytes || !systemMemory) return null;
    return ramFitForBytes(neededBytes, systemMemory);
  };

  // The facets are stored with the download, so the installed model page can show them later.
  const remoteFacets = facetSummaryFromModel(model);
  const storedFacets = parseFacets(storedRow?.facets);
  const facets = isLocal ? storedFacets : remoteFacets;
  const groupPrecisions = ggufGroups.map((g) => g.main.precision);
  const precisions = isLocal ? [...downloadedPrecisions] : groupPrecisions;

  // Capabilities: inferred from the Hub's tags and chat template, or confirmed by a scan when installed.
  const capabilityBadges = isLocal
    ? confirmedBadges
    : inferredCapabilityBadges(inferredCapabilities(model));
  // The RAM fit of the repo reads as one more fact, after the facets.
  const fitFacts = isLocal
    ? []
    : [
        fitCell(
          cardRamVerdict(remoteFacets.paramCount, systemMemory),
          remoteFacets.paramCountApproximate,
        ),
      ];
  const facetFacts = facets ? facetFactsOf(facets, precisions) : [];
  const specCells = isLocal
    ? installedSpecCells(storedRow, storedFacets)
    : hubSpecCells(model, remoteFacets, groupPrecisions);

  const handleDownload = (group: GGUFGroup) => {
    if (playgroundDetail) {
      playgroundDetail.downloadVariant(group);
      return;
    }
    useDownloadStore.getState().enqueue({
      repoId,
      main: group.main,
      sidecars: group.sidecars,
      facets: remoteFacets,
    });
  };

  const busy = isDownloading || (playgroundDetail?.adding ?? false);
  // Downloading into GenieX needs the CLI; an image file does not. Another Playground download blocks either.
  const cliBlock = playground?.kind === "image" ? null : cliLock;
  const llmVariantState = (group: GGUFGroup) => ({ ...installedStateOf(group), unavailable: null });
  const llmLoadAction = () => ({ label: "Load & Chat", onClick: () => setSelectorOpen(true) });
  // The variants come from the file list: a Playground tool lists its own (its quants, without shards or projectors).
  const variants = playgroundDetail ? playgroundDetail.variantsOf(files.data ?? []) : ggufGroups;
  const deleteCopy = removeInstalledCopy(confirmDelete ?? model.id);
  const menu: ItemRowMenuItem[] = [
    {
      label: "Open on Hugging Face",
      icon: <OpenRegular />,
      onClick: () => openHubModelPage(model.id),
    },
    ...(isLocal
      ? [
          {
            label: "Delete",
            icon: <DeleteRegular />,
            onClick: () => setConfirmDelete(model.id),
            disabled: cliLock !== null,
            disabledReason: cliLock,
          },
        ]
      : []),
  ];

  return (
    <ModelDetailLayout
      title={model.id}
      subtitle={model.author}
      actions={
        <ModelDetailActions
          name={model.id}
          primary={
            isLocal
              ? {
                  label: "Load & Chat",
                  onClick: () => setSelectorOpen(true),
                  blockedReason: cliLock,
                }
              : undefined
          }
          menu={menu}
        />
      }
    >
      {/* What the user came for first: the installed state, or the variant to download. */}
      {isLocal ? (
        <SettingsRowCard
          title="Installed on this device"
          description={precisions.length > 0 ? precisions.join(" · ") : undefined}
        />
      ) : (
        <>
          {model.gated && !playground && (
            <SettingsRowCard
              title="Gated repo"
              description="Access must be requested on Hugging Face."
              icon={<WarningRegular />}
            />
          )}
          {playgroundDetail?.reason && (
            <SettingsRowCard
              title={playgroundDetail.reasonTitle}
              description={playgroundDetail.reason}
              icon={<WarningRegular />}
            />
          )}
          {/* The file list drives the variant list: each shows its own loading and retry. */}
          {files.status === "loading" && <SkeletonBlock height={56} />}
          {files.status === "error" && (
            <RetryBlock compact error={files.error} subject="Hugging Face" onRetry={files.retry} />
          )}
          {variants.length > 0 && (
            <GGUFVariantList
              groups={variants}
              stateOf={playgroundDetail?.stateOf ?? llmVariantState}
              fitFor={(group) =>
                estimateRamFitFromFileSize(group.main.size ?? 0) ??
                estimateMemoryRequirement(precisionInfo(group.main.precision).bitsPerWeight ?? 4)
              }
              busy={busy}
              blockedReason={cliBlock ?? playgroundDetail?.blockedReason ?? null}
              downloadingLabel={playground ? "Downloading…" : "Pulling…"}
              onDownload={handleDownload}
              loadActionOf={playgroundDetail?.loadActionOf ?? llmLoadAction}
              note={playgroundDetail?.note}
            />
          )}
        </>
      )}

      <ModelFacts facts={[...facetFacts, ...fitFacts]} />
      <CapabilitiesSection badges={capabilityBadges} isInferred={!isLocal} />

      <ModelSpecSection title="Specifications" cells={specCells} />
      {!isLocal && <ModelFilesSection rows={fileRows} />}

      <ModelCardPanel>{readmeBody(repoId, isLocal, localCard, readme)}</ModelCardPanel>

      {confirmDelete && (
        <ConfirmDialog
          title={deleteCopy.title}
          message={deleteCopy.body}
          confirmLabel="Remove"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </ModelDetailLayout>
  );
}
