import { Button } from "@fluentui/react-components";
import type { DispatchMemory } from "../../../types";
import { Flex } from "../../ui/Flex/Flex";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

interface DispatchMemoryRowProps {
  /** An active entry. */
  entry: DispatchMemory;
  onEdit: () => void;
  onDelete: () => void;
}

/** One active memory entry in Settings, as a child row: its text, Edit and Delete. */
export function DispatchMemoryRow({ entry, onEdit, onDelete }: DispatchMemoryRowProps) {
  return (
    <SettingsRowCard title={entry.content}>
      <Flex align="center" gap="s">
        <Button size="small" appearance="secondary" onClick={onEdit}>
          Edit
        </Button>
        <Button size="small" appearance="secondary" onClick={onDelete}>
          Delete
        </Button>
      </Flex>
    </SettingsRowCard>
  );
}
