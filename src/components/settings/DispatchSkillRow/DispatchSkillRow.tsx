import { Button, Switch } from "@fluentui/react-components";
import type { DispatchSkill } from "../../../types";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import "./DispatchSkillRow.css";

interface DispatchSkillRowProps {
  skill: DispatchSkill;
  /** Turns the skill on or off for new conversations. */
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** One Dispatch skill in Settings: its name and description, the on switch, Edit and Delete. */
export function DispatchSkillRow({ skill, onToggle, onEdit, onDelete }: DispatchSkillRowProps) {
  return (
    <Flex align="center" gap="m" className="dispatch-skill-row">
      <Flex direction="column" gap="xxs" grow className="dispatch-skill-row__text">
        <BodyStrong>{skill.name}</BodyStrong>
        {skill.description && <Meta>{skill.description}</Meta>}
      </Flex>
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
  );
}
