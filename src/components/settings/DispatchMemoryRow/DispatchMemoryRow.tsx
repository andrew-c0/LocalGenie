import { DeleteRegular, EditRegular } from "@fluentui/react-icons";
import type { DispatchMemory } from "../../../types";
import { ItemRowMenu } from "../../ui/ItemRowMenu/ItemRowMenu";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

interface DispatchMemoryRowProps {
  /** An active entry. */
  entry: DispatchMemory;
  onEdit: () => void;
  /** Opens the delete confirmation of the group. */
  onDelete: () => void;
}

/** One active memory entry in Settings, as a child row: its text and a menu with Edit and Delete. */
export function DispatchMemoryRow({ entry, onEdit, onDelete }: DispatchMemoryRowProps) {
  return (
    <SettingsRowCard title={entry.content}>
      <ItemRowMenu
        name={entry.content}
        items={[
          { label: "Edit", icon: <EditRegular />, onClick: onEdit },
          { label: "Delete", icon: <DeleteRegular />, onClick: onDelete },
        ]}
      />
    </SettingsRowCard>
  );
}
