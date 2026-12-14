import CompactionGroup from "../../settings/CompactionGroup/CompactionGroup";
import { useCompactionDraft } from "../../settings/CompactionGroup/useCompactionDraft";
import RamHeadroomGroup from "../../settings/RamHeadroomGroup/RamHeadroomGroup";
import { useRamHeadroomDraft } from "../../settings/RamHeadroomGroup/useRamHeadroomDraft";
import { Flex } from "../../ui/Flex/Flex";
import { SettingsReset } from "../../ui/SettingsReset/SettingsReset";

/**
 * The Settings page for all models: memory headroom and conversation compaction. Each change is saved as it is made;
 * the reset in the More expander puts both back to their defaults and saves them.
 */
export default function AllModelsSettings() {
  const memory = useRamHeadroomDraft();
  const compaction = useCompactionDraft();

  return (
    <Flex direction="column" gap="xs">
      <RamHeadroomGroup draft={memory} />
      <CompactionGroup draft={compaction} />
      <SettingsReset
        description="Restores the memory and compaction defaults, and saves them."
        confirmTitle="Reset settings for all models"
        confirmMessage="Memory and Conversation compaction go back to their defaults and are saved. Nothing else changes."
        onReset={() => {
          memory.resetToDefaults();
          compaction.resetToDefaults();
        }}
      />
    </Flex>
  );
}
