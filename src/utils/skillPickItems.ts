import type { DispatchSkill } from "../types";
import type { PickItem } from "./pickList";

/** The reason a skill that is off in Settings cannot be attached. */
export const SKILL_OFF_REASON = "Off in Settings. Turn it on under Dispatch skills.";

/**
 * The skills chip's rows: every skill, in the order stored. A skill that is off in Settings cannot be picked and shows
 * its reason; a skill is ticked when it is picked for the next conversation and is on. Skills have no groups.
 */
export function skillPickItems(
  skills: readonly DispatchSkill[],
  pickedIds: readonly string[],
): PickItem[] {
  return skills.map((skill) => ({
    id: skill.id,
    name: skill.name,
    description: skill.description.trim() === "" ? null : skill.description.trim(),
    group: null,
    checked: skill.enabled && pickedIds.includes(skill.id),
    available: skill.enabled,
    reason: skill.enabled ? null : SKILL_OFF_REASON,
    marks: [],
  }));
}
