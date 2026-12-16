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
import { openSpeechHubReleasesPage } from "../../../components/models/openSpeechHubReleasesPage";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog/ConfirmDialog";
import { ExternalLink } from "../../../components/ui/ExternalLink/ExternalLink";
import type { ItemRowMenuItem } from "../../../components/ui/ItemRowMenu/ItemRowMenu";
import { SettingsRowCard } from "../../../components/ui/SettingsRowCard/SettingsRowCard";
import { routeById } from "../../../navigation/routeUtils";
import type { SpeechHubRelease } from "../../../types";
import { formatBytes } from "../../../utils/format";
import { downloadButtonLabelOf } from "../../../utils/modelRecommendations";
import { deleteBodyOf } from "../../../utils/playgroundLocalModels";
import { deleteModelTitle } from "../../../utils/playgroundText";
import {
  type SpeechHubTool,
  speechHubFactsOf,
  speechHubToolInfoOf,
} from "../../../utils/speechHub";
import type { SpeechHubDetailView } from "./useSpeechHubDetail";

interface SpeechHubDetailContentProps {
  tool: SpeechHubTool;
  release: SpeechHubRelease;
  view: SpeechHubDetailView;
}

/** A release's page once it is in the list: its state, facts, Files, and the primary action and menu. */
export function SpeechHubDetailContent({ tool, release, view }: SpeechHubDetailContentProps) {
  const navigate = useNavigate();
  const releasesUrl = speechHubToolInfoOf(tool).releasesUrl;
  const { installed, deletion, download } = view;
  const toolTitle = routeById("playground-audio")?.title ?? "Audio";
  const isDeleting = installed !== null && deletion.deletingModelId === installed.id;

  const menu: ItemRowMenuItem[] = [
    {
      label: "Open on GitHub",
      icon: <OpenRegular />,
      onClick: () => openSpeechHubReleasesPage(releasesUrl),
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
    ...speechHubFactsOf(release),
    {
      label: "Source",
      value: <ExternalLink url={releasesUrl}>Open on GitHub</ExternalLink>,
    },
  ];

  return (
    <ModelDetailLayout
      title={release.name}
      subtitle="Model from the sherpa-onnx releases on GitHub."
      actions={<ModelDetailActions name={release.name} primary={primary} menu={menu} />}
    >
      <SettingsRowCard
        title={installed ? "Installed on this device" : "Not installed"}
        description={installed ? toolTitle : "Download it to use it in the Playground."}
      />
      {release.unsupportedReason && (
        <SettingsRowCard
          title="Cannot run in the Playground"
          description={release.unsupportedReason}
          icon={<WarningRegular />}
        />
      )}

      <ModelFacts facts={facts} />
      <ModelFilesSection
        rows={[
          {
            key: release.assetName,
            name: release.assetName,
            sizeLabel: formatBytes(release.sizeBytes),
            source: { label: "GitHub releases", url: releasesUrl },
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
