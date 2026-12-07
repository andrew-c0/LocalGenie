import { BookRegular } from "@fluentui/react-icons";
import { skillsChipLabel } from "../../../utils/dispatchSkills";
import { ChipPopover } from "../../ui/ChipPopover/ChipPopover";
import { SkillsChipBody } from "./SkillsChipBody";
import type { SkillPicks } from "./useSkillPicks";

interface SkillsChipProps {
  picks: SkillPicks;
  /** The tools switched off in the new conversation's draft. */
  switchedOff: readonly string[];
}

/**
 * The skills chip under a new conversation's field: "Skills" with the count attached, and a panel with one switch per
 * enabled skill and the budget of the rules, the tools and the skills. The picked skills are attached when the
 * conversation starts.
 */
export function SkillsChip({ picks, switchedOff }: SkillsChipProps) {
  const label = skillsChipLabel(picks.attached.length);

  return (
    <ChipPopover
      icon={<BookRegular />}
      text={label}
      label={label}
      heading="Skills for this conversation"
    >
      <SkillsChipBody picks={picks} switchedOff={switchedOff} />
    </ChipPopover>
  );
}
