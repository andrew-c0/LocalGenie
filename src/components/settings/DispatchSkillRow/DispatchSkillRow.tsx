import { Button, Switch } from "@fluentui/react-components";
import type { DispatchSkill } from "../../../types";
import { Flex } from "../../ui/Flex/Flex";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

interface DispatchSkillRowProps {
  skill: DispatchSkill;
  /** Turns the skill on or off for new conversations. */
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** One Dispatch skill in Settings, as a child row: its name and description, the on switch, Edit and Delete. */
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
