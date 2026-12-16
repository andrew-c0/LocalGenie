import type { CatalogSection } from "../../../utils/playgroundModelsCatalog";
import { SettingsSection } from "../../ui/SettingsSection/SettingsSection";
import { PlaygroundRuntimeNote } from "../PlaygroundRuntimeNote/PlaygroundRuntimeNote";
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
  return (
    <SettingsSection title={section.label}>
      <PlaygroundRuntimeNote group={section.group} />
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
