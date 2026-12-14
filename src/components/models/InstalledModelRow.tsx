import { ChatRegular, DeleteRegular } from "@fluentui/react-icons";
import { useCliLock } from "../../hooks/useCliLock";
import { useModelCapabilityBadges } from "../../hooks/useModelCapabilityBadges";
import type { DbDownloadedModel } from "../../services/database";
import type { ModelInfo } from "../../types";
import { localRowData } from "../../utils/modelListRow";
import { ModelListRow } from "../ui/ModelListRow/ModelListRow";

interface InstalledModelRowProps {
  model: ModelInfo;
  /** The downloaded-model row for this model, when the database has one. */
  stored: DbDownloadedModel | undefined;
  isLoaded: boolean;
  isDownloading: boolean;
  onOpenSelector: () => void;
  onRemove: (name: string) => void;
  onDetails: (name: string) => void;
}

/**
 * One installed model as a list row. Its capability icons come from the model's stored scan, read per row,
 * which is why this wrapper exists: a hook cannot run inside the list's map. Load and Remove are in the row's menu and need the GenieX
 * CLI; while it is missing they are off, with its reason.
 */
export function InstalledModelRow({
  model,
  stored,
  isLoaded,
  isDownloading,
  onOpenSelector,
  onRemove,
  onDetails,
}: InstalledModelRowProps) {
  const capabilityBadges = useModelCapabilityBadges(model.name);
  const cliLock = useCliLock();
  const listRow = localRowData(model, stored, capabilityBadges, {
    loaded: isLoaded,
    downloading: isDownloading,
  });
  return (
    <ModelListRow
      model={listRow}
      onOpen={() => onDetails(model.name)}
      menu={[
        {
          label: "Load & Chat",
          icon: <ChatRegular />,
          onClick: onOpenSelector,
          disabled: isLoaded || cliLock !== null,
          disabledReason: isLoaded ? "This model is already loaded" : cliLock,
        },
        {
          label: "Remove",
          icon: <DeleteRegular />,
          onClick: () => onRemove(model.name),
          disabled: cliLock !== null,
          disabledReason: cliLock,
        },
      ]}
    />
  );
}
