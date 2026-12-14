import { Button } from "@fluentui/react-components";
import { WarningRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { useRuntimeLocks } from "../../../hooks/useRuntimeLocks";
import { type CatalogSection, runtimeNeedOf } from "../../../utils/playgroundModelsCatalog";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { SettingsSection } from "../../ui/SettingsSection/SettingsSection";
import { PlaygroundCatalogRow } from "./PlaygroundCatalogRow/PlaygroundCatalogRow";

interface PlaygroundCatalogSectionProps {
  section: CatalogSection;
  /** Another Playground download is running. Downloads run one at a time. */
  isAnyDownloading: boolean;
  /** The installed model whose delete is running, or null. */
  deletingModelId: string | null;
  onDelete: (modelId: string) => void;
}

/**
 * One tool's models under a Settings-style subtitle. When the tool's runtime is missing, the first row says so
 * with a button to Settings > Runtimes. The models can still be downloaded; only running them needs the runtime.
 */
export function PlaygroundCatalogSection({
  section,
  isAnyDownloading,
  deletingModelId,
  onDelete,
}: PlaygroundCatalogSectionProps) {
  const navigate = useNavigate();
  const lockedReason = useRuntimeLocks()(runtimeNeedOf(section.group));

  return (
    <SettingsSection title={section.label}>
      {lockedReason && (
        <SettingsRowCard
          title="Runtime needed to run these models"
          description={lockedReason}
          icon={<WarningRegular />}
        >
          <Button appearance="secondary" onClick={() => navigate("/settings/runtimes")}>
            Open Runtimes
          </Button>
        </SettingsRowCard>
      )}
      {section.rows.map((row) => (
        <PlaygroundCatalogRow
          key={row.id}
          row={row}
          isDeleteBusy={deletingModelId === row.id}
          isAnyDownloading={isAnyDownloading}
          onDelete={onDelete}
        />
      ))}
    </SettingsSection>
  );
}
