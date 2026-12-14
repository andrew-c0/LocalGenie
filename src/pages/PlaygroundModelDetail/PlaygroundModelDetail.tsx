import { ArrowDownloadRegular, DeleteRegular, OpenRegular } from "@fluentui/react-icons";
import { useNavigate, useParams } from "react-router-dom";
import { CapabilitiesSection } from "../../components/models/CapabilitiesSection";
import { ModelDetailActions } from "../../components/models/ModelDetailActions/ModelDetailActions";
import { ModelDetailLayout } from "../../components/models/ModelDetailLayout";
import { type ModelFact, ModelFacts } from "../../components/models/ModelFacts/ModelFacts";
import type { ModelFileRow } from "../../components/models/ModelFilesSection/ModelFileLine";
import { ModelFilesSection } from "../../components/models/ModelFilesSection/ModelFilesSection";
import { ModelSpecSection } from "../../components/models/ModelSpecSection/ModelSpecSection";
import { openHubModelPage } from "../../components/models/openHubModelPage";
import { downloadCatalogModel } from "../../components/playground/playgroundSelection";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog/ConfirmDialog";
import { ExternalLink } from "../../components/ui/ExternalLink/ExternalLink";
import type { ItemRowMenuItem } from "../../components/ui/ItemRowMenu/ItemRowMenu";
import { SettingsRowCard } from "../../components/ui/SettingsRowCard/SettingsRowCard";
import { useCliLock } from "../../hooks/useCliLock";
import { useBreadcrumbLabel } from "../../navigation/useBreadcrumbLabel";
import { downloadButtonLabelOf } from "../../utils/modelRecommendations";
import type { SpecCell } from "../../utils/modelSpecs";
import { deleteBodyOf } from "../../utils/playgroundLocalModels";
import {
  groupOfParam,
  type PlaygroundModelFile,
  playgroundModelDetailOf,
} from "../../utils/playgroundModelDetail";
import { deleteModelTitle } from "../../utils/playgroundText";
import { PlaygroundModelReadme } from "./PlaygroundModelReadme";
import { PlaygroundModelUnavailable } from "./PlaygroundModelUnavailable";
import { usePlaygroundModelDetail } from "./usePlaygroundModelDetail";

/** A fact of the facts panel. A cell with a link shows its value as that link. */
function factOf(cell: SpecCell): ModelFact {
  const value =
    cell.href && cell.value ? (
      <ExternalLink url={cell.href}>{cell.value}</ExternalLink>
    ) : (
      cell.value
    );
  return { label: cell.label, value };
}

/** The Files accordion's rows: each file's name and size, and the repo or page it comes from. */
function fileRowsOf(files: PlaygroundModelFile[]): ModelFileRow[] {
  return files.map((file) => ({
    key: file.name,
    name: file.name,
    sizeLabel: file.sizeLabel,
    source: { label: file.sourceLabel, url: file.sourceUrl },
  }));
}

/**
 * One curated Playground model (`/models/playground/:group/:modelId`): its state first, then the facts, the
 * capabilities, the collapsed Specifications and Files, and the model card. Download or open-in-tool is the
 * primary action; delete and the Hugging Face page are in the menu.
 */
export default function PlaygroundModelDetail() {
  const { group = "", modelId = "" } = useParams<{ group: string; modelId: string }>();
  const navigate = useNavigate();
  const detailState = usePlaygroundModelDetail(groupOfParam(group), modelId);
  const { entry, download, installed, deletion } = detailState;
  useBreadcrumbLabel(entry?.model.name ?? null);
  // An OCR model is downloaded, deleted and run through the GenieX CLI, so its actions wait for it.
  const cliLock = useCliLock();
  const ocrLock = entry?.kind === "ocr" ? cliLock : null;

  if (!entry)
    return (
      <PlaygroundModelUnavailable status={detailState.status} failures={detailState.failures} />
    );

  const isDownloading = download?.status === "downloading";
  const detail = playgroundModelDetailOf(entry, {
    installed: installed !== null,
    downloading: isDownloading,
  });

  const openInTool = () => {
    const path = detailState.openTool();
    if (path) navigate(path);
  };

  const downloadBlocked =
    ocrLock ??
    (isDownloading
      ? "This model is downloading"
      : detailState.isAnyDownloading
        ? "Another Playground download is running"
        : null);

  const menu: ItemRowMenuItem[] = [
    ...(detail.cardRepo
      ? [
          {
            label: "Open on Hugging Face",
            icon: <OpenRegular />,
            onClick: () => openHubModelPage(detail.cardRepo ?? ""),
          },
        ]
      : []),
    ...(installed
      ? [
          {
            label: "Delete",
            icon: <DeleteRegular />,
            onClick: () => deletion.requestDelete(installed),
            disabled: deletion.deletingModelId === installed.id || ocrLock !== null,
            disabledReason:
              ocrLock ??
              (deletion.deletingModelId === installed.id ? "This model is being deleted" : null),
          },
        ]
      : []),
  ];

  return (
    <ModelDetailLayout
      title={detail.name}
      subtitle={detail.description || undefined}
      actions={
        <ModelDetailActions
          name={detail.name}
          primary={
            installed
              ? detailState.toolTitle
                ? {
                    label: `Open in ${detailState.toolTitle}`,
                    icon: <OpenRegular />,
                    onClick: openInTool,
                    blockedReason: ocrLock,
                  }
                : undefined
              : {
                  label: downloadButtonLabelOf(download),
                  icon: <ArrowDownloadRegular />,
                  onClick: () => downloadCatalogModel(entry.kind, entry.model),
                  blockedReason: downloadBlocked,
                }
          }
          menu={menu}
        />
      }
    >
      {/* What the user came for first: whether the model is installed. */}
      <SettingsRowCard
        title={installed ? "Installed on this device" : "Not installed"}
        description={
          installed
            ? (detailState.toolTitle ?? undefined)
            : "Download it to use it in the Playground."
        }
      />

      <ModelFacts facts={detail.facts.map(factOf)} />
      <CapabilitiesSection badges={detail.capabilities} />
      <ModelSpecSection title="Specifications" cells={detail.specs} />
      <ModelFilesSection rows={fileRowsOf(detail.files)} />
      <PlaygroundModelReadme cardRepo={detail.cardRepo} sourceUrl={detail.sourceUrl} />

      {deletion.pendingModel && (
        <ConfirmDialog
          title={deleteModelTitle(deletion.pendingModel.label)}
          message={deleteBodyOf(deletion.pendingModel)}
          confirmLabel="Delete"
          onConfirm={deletion.confirmDelete}
          onCancel={deletion.cancelDelete}
        />
      )}
    </ModelDetailLayout>
  );
}
