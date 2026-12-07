import { Checkbox } from "@fluentui/react-components";
import type { DispatchSkill } from "../../../types";
import { canPickScheduleSkill, SCHEDULE_SKILLS_MAX } from "../../../utils/dispatchScheduleLimits";
import { Flex } from "../../ui/Flex/Flex";
import { LabelledGroup } from "../../ui/LabelledGroup/LabelledGroup";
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
 * The skills a schedule attaches to each conversation it starts: a checkbox per skill that is on, at most eight. A skill
 * that is later turned off or deleted is left out of the run, and the run's outcome says so.
 */
export function ScheduleSkillsField({
  skills,
  selectedIds,
  onChange,
  error,
}: ScheduleSkillsFieldProps) {
  const atLimit = !canPickScheduleSkill(selectedIds.length);

  const setPicked = (id: string, picked: boolean) => {
    const others = selectedIds.filter((item) => item !== id);
    onChange(picked ? [...others, id] : others);
  };

  return (
    <LabelledGroup
      label="Skills"
      hint={`Up to ${SCHEDULE_SKILLS_MAX}. ${selectedIds.length} picked.`}
      error={error}
    >
      {skills.length === 0 ? (
        <Meta>No skills are on. Turn one on in Settings &gt; Dispatch skills to attach it.</Meta>
      ) : (
        <Flex direction="column" gap="xs">
          {skills.map((skill) => {
            const checked = selectedIds.includes(skill.id);
            return (
              <Checkbox
                key={skill.id}
                label={skill.name}
                checked={checked}
                disabled={!checked && atLimit}
                onChange={(_, data) => setPicked(skill.id, data.checked === true)}
              />
            );
          })}
        </Flex>
      )}
    </LabelledGroup>
  );
}
