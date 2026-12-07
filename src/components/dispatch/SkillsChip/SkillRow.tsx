import { Switch } from "@fluentui/react-components";
import type { DispatchSkill } from "../../../types";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

interface SkillRowProps {
  skill: DispatchSkill;
  /** The skill is picked for the next conversation. */
  checked: boolean;
  /** Picking is off: the conversation already holds the most skills. */
  disabled: boolean;
  onToggle: () => void;
}

/** One skill in the skills chip's panel: its switch, labelled with the name, and the description under it. */
export function SkillRow({ skill, checked, disabled, onToggle }: SkillRowProps) {
  return (
    <Flex direction="column" gap="xxs">
      <Switch label={skill.name} checked={checked} disabled={disabled} onChange={onToggle} />
      {skill.description !== "" && <Meta>{skill.description}</Meta>}
    </Flex>
  );
}
