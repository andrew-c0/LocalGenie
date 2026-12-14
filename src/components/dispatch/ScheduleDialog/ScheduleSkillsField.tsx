import type { DispatchSkill } from "../../../types";
import { SCHEDULE_SKILLS_MAX } from "../../../utils/dispatchScheduleLimits";
import { LabelledGroup } from "../../ui/LabelledGroup/LabelledGroup";
import { MultiSelectDropdown } from "../../ui/MultiSelectDropdown/MultiSelectDropdown";
import { Meta } from "../../ui/Typography/Typography";

interface ScheduleSkillsFieldProps {
  /** The skills that are on: the only ones the form offers. */
  skills: DispatchSkill[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** The problem with the skill count, or null. */
  error: string | null;
}

/**
 * The skills a schedule attaches to each conversation it starts: a multi-select of the skills that are on, at most
 * eight. A skill that is later turned off or deleted is left out of the run, and the run's outcome says so. The list
 * opens in the portal, not inline: the dialog's content scrolls and would clip it.
 */
export function ScheduleSkillsField({
  skills,
  selectedIds,
  onChange,
  error,
}: ScheduleSkillsFieldProps) {
  return (
    <LabelledGroup
      label="Skills"
      hint={`Up to ${SCHEDULE_SKILLS_MAX}. ${selectedIds.length} picked.`}
      error={error}
    >
      {skills.length === 0 ? (
        <Meta>No skills are on. Turn one on in Settings &gt; Dispatch skills to attach it.</Meta>
      ) : (
        <MultiSelectDropdown
          ariaLabel="Skills for this schedule"
          placeholder="Pick skills"
          options={skills.map((skill) => ({
            value: skill.id,
            label: skill.name,
            description: skill.description,
          }))}
          selected={selectedIds}
          onChange={onChange}
          max={SCHEDULE_SKILLS_MAX}
        />
      )}
    </LabelledGroup>
  );
}
