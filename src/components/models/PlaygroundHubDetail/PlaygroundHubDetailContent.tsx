import {
  ArrowDownloadRegular,
  DeleteRegular,
  OpenRegular,
  WarningRegular,
} from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { formatBytes } from "../../../utils/format";
import { downloadButtonLabelOf } from "../../../utils/modelRecommendations";
import { deleteBodyOf } from "../../../utils/playgroundLocalModels";
import { deleteModelTitle } from "../../../utils/playgroundText";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import type { ItemRowMenuItem } from "../../ui/ItemRowMenu/ItemRowMenu";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { ModelDetailActions } from "../ModelDetailActions/ModelDetailActions";
import { ModelDetailLayout } from "../ModelDetailLayout";
import { ModelFacts } from "../ModelFacts/ModelFacts";
import { ModelFilesSection } from "../ModelFilesSection/ModelFilesSection";
import type {
  PlaygroundHubDetailView,
  PlaygroundHubItem,
  PlaygroundHubKind,
} from "./playgroundHubDetail";

interface PlaygroundHubDetailContentProps<T extends PlaygroundHubItem> {
  kind: PlaygroundHubKind<T>;
  item: T;
  view: PlaygroundHubDetailView<T>;
}

/** An item's page once it is in the list: its state, facts, Files, and the primary action and menu. */
export function PlaygroundHubDetailContent<T extends PlaygroundHubItem>({
  kind,
  item,
  view,
}: PlaygroundHubDetailContentProps<T>) {
  const navigate = useNavigate();
  const { installed, deletion, download } = view;
  const { toolTitle } = kind;
  const isDeleting = installed !== null && deletion.deletingModelId === installed.id;
  const fileName = kind.fileNameOf(item);

  const menu: ItemRowMenuItem[] = [
    {
      label: kind.openSource.label,
      icon: <OpenRegular />,
      onClick: kind.openSource.open,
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

  return (
    <ModelDetailLayout
      title={item.name}
      subtitle={kind.subtitle}
      actions={<ModelDetailActions name={item.name} primary={primary} menu={menu} />}
    >
      <SettingsRowCard
        title={installed ? "Installed on this device" : "Not installed"}
        description={installed ? toolTitle : "Download it to use it in the Playground."}
      />
      {kind.showListError && view.error && (
        <RetryBlock compact error={view.error} subject={kind.subject} onRetry={view.retry} />
      )}
      {item.unsupportedReason && (
        <SettingsRowCard
          title="Cannot run in the Playground"
          description={item.unsupportedReason}
          icon={<WarningRegular />}
        />
      )}

      <ModelFacts facts={kind.factsOf(item)} />
      <ModelFilesSection
        rows={[
          {
            key: fileName,
            name: fileName,
            sizeLabel: formatBytes(item.sizeBytes),
            source: kind.source,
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
