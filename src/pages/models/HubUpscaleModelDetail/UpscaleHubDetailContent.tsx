import {
  ArrowDownloadRegular,
  DeleteRegular,
  OpenRegular,
  WarningRegular,
} from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { ModelDetailActions } from "../../../components/models/ModelDetailActions/ModelDetailActions";
import { ModelDetailLayout } from "../../../components/models/ModelDetailLayout";
import { type ModelFact, ModelFacts } from "../../../components/models/ModelFacts/ModelFacts";
import { ModelFilesSection } from "../../../components/models/ModelFilesSection/ModelFilesSection";
import { openHubModelPage } from "../../../components/models/openHubModelPage";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog/ConfirmDialog";
import { ExternalLink } from "../../../components/ui/ExternalLink/ExternalLink";
import type { ItemRowMenuItem } from "../../../components/ui/ItemRowMenu/ItemRowMenu";
import { RetryBlock } from "../../../components/ui/RetryBlock/RetryBlock";
import { SettingsRowCard } from "../../../components/ui/SettingsRowCard/SettingsRowCard";
import { routeById } from "../../../navigation/routeUtils";
import type { UpscaleHubModel } from "../../../types";
import { formatBytes } from "../../../utils/format";
import { downloadButtonLabelOf } from "../../../utils/modelRecommendations";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { deleteBodyOf } from "../../../utils/playgroundLocalModels";
import { deleteModelTitle } from "../../../utils/playgroundText";
import { UPSCALE_HUB_REPO, UPSCALE_HUB_URL, upscaleHubFactsOf } from "../../../utils/upscaleHub";
import { UPSCALE_TAB_LABEL } from "../../../utils/upscaleText";
import type { UpscaleHubDetailView } from "./useUpscaleHubDetail";

interface UpscaleHubDetailContentProps {
  model: UpscaleHubModel;
  view: UpscaleHubDetailView;
}

/** A repo file's page once it is in the list: its state, facts, Files, and the primary action and menu. */
export function UpscaleHubDetailContent({ model, view }: UpscaleHubDetailContentProps) {
  const navigate = useNavigate();
  const { installed, deletion, download } = view;
  const toolTitle = routeById("playground-image-upscaling")?.title ?? UPSCALE_TAB_LABEL;
  const isDeleting = installed !== null && deletion.deletingModelId === installed.id;

  const menu: ItemRowMenuItem[] = [
    {
      label: "Open on Hugging Face",
      icon: <OpenRegular />,
      onClick: () => openHubModelPage(UPSCALE_HUB_REPO),
    },
    ...(installed
      ? [
          {
            label: "Delete",
            icon: <DeleteRegular />,
            onClick: () => deletion.requestDelete(installed),
            disabled: isDeleting,
            disabledReason: isDeleting ? "This model is being deleted" : null,
          },
        ]
      : []),
  ];

  const primary = installed
    ? {
        label: `Open in ${toolTitle}`,
        icon: <OpenRegular />,
        onClick: () => {
          const path = view.openTool();
          if (path) navigate(path);
        },
      }
    : {
        label: downloadButtonLabelOf(download),
        icon: <ArrowDownloadRegular />,
        onClick: view.startDownload,
        blockedReason: view.downloadBlockedReason,
      };

  const facts: ModelFact[] = [
    ...upscaleHubFactsOf(model),
    {
      label: "Original model",
      value: model.originalUrl ? (
        <ExternalLink url={model.originalUrl}>Open original model</ExternalLink>
      ) : null,
    },
    {
      label: "Repository",
      value: <ExternalLink url={UPSCALE_HUB_URL}>Open on Hugging Face</ExternalLink>,
    },
  ];

  return (
    <ModelDetailLayout
      title={model.name}
      subtitle={`Upscaling model from the Hugging Face repo ${UPSCALE_HUB_REPO}.`}
      actions={<ModelDetailActions name={model.name} primary={primary} menu={menu} />}
    >
      <SettingsRowCard
        title={installed ? "Installed on this device" : "Not installed"}
        description={installed ? toolTitle : "Download it to use it in the Playground."}
      />
      {view.error && (
        <RetryBlock
          compact
          error={view.error}
          subject={SERVICE_NAMES.huggingFace}
          onRetry={view.retry}
        />
      )}
      {model.unsupportedReason && (
        <SettingsRowCard
          title="Cannot run in the Playground"
          description={model.unsupportedReason}
          icon={<WarningRegular />}
        />
      )}

      <ModelFacts facts={facts} />
      <ModelFilesSection
        rows={[
          {
            key: model.fileName,
            name: model.fileName,
            sizeLabel: formatBytes(model.sizeBytes),
            source: { label: "Hugging Face", url: UPSCALE_HUB_URL },
          },
        ]}
      />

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
