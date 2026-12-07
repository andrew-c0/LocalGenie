import type { AttachedSkill } from "../../../types";
import { Meta } from "../../ui/Typography/Typography";

/** The skills a conversation attached when it started, read-only: "Skills: a, b". Renders nothing without skills. */
export function AttachedSkillsLine({ skills }: { skills: AttachedSkill[] }) {
  if (skills.length === 0) return null;
  return <Meta>Skills: {skills.map((skill) => skill.name).join(", ")}</Meta>;
}
