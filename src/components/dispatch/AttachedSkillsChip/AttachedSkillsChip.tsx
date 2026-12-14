import { BookRegular } from "@fluentui/react-icons";
import type { AttachedSkill } from "../../../types";
import { skillsChipLabel } from "../../../utils/dispatchSkills";
import { ChipPopover } from "../../ui/ChipPopover/ChipPopover";
import { Body, Meta } from "../../ui/Typography/Typography";

/** The skills a conversation attached when it started, read-only: "Skills N" in the composer's row, and their names. */
export function AttachedSkillsChip({ skills }: { skills: readonly AttachedSkill[] }) {
  const label = skillsChipLabel(skills.length);
  return (
    <ChipPopover
      icon={<BookRegular />}
      text={label}
      label={label}
      heading="Skills of this conversation"
    >
      {skills.map((skill) => (
        <Body key={skill.name}>{skill.name}</Body>
      ))}
      <Meta>
        {skills.length === 0
          ? "No skills were attached when this conversation started."
          : "Attached when the conversation started. They cannot be changed here."}
      </Meta>
    </ChipPopover>
  );
}
