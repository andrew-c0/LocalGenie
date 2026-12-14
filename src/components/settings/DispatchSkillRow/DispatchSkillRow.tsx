import { Switch } from "@fluentui/react-components";
import { DeleteRegular, EditRegular } from "@fluentui/react-icons";
import type { DispatchSkill } from "../../../types";
import { Flex } from "../../ui/Flex/Flex";
import { ItemRowMenu } from "../../ui/ItemRowMenu/ItemRowMenu";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

interface DispatchSkillRowProps {
  skill: DispatchSkill;
  /** Turns the skill on or off for new conversations. */
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  /** Opens the delete confirmation of the group. */
  onDelete: () => void;
}

/** One Dispatch skill in Settings, as a child row: its name and description, the on switch and a menu with Edit and Delete. */
export function DispatchSkillRow({ skill, onToggle, onEdit, onDelete }: DispatchSkillRowProps) {
  return (
    <SettingsRowCard title={skill.name} description={skill.description || undefined}>
      <Flex align="center" gap="s">
        <Switch
          aria-label={`Use ${skill.name} in new conversations`}
          label={skill.enabled ? "On" : "Off"}
          checked={skill.enabled}
          onChange={(_, data) => onToggle(data.checked)}
        />
        <ItemRowMenu
          name={skill.name}
          items={[
            { label: "Edit", icon: <EditRegular />, onClick: onEdit },
            { label: "Delete", icon: <DeleteRegular />, onClick: onDelete },
          ]}
        />
      </Flex>
    </SettingsRowCard>
  );
}
