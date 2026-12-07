import type { DispatchSkill, DispatchSkillInput } from "../types";

// These mirror the constants in src-tauri/src/commands/dispatch_skills.rs. The backend checks them again on
// save; the form uses them for live counters and field messages.

/** Longest skill name, in characters. A name is required. */
export const SKILL_NAME_MAX_CHARS = 40;
/** Longest skill description, in characters. A description may be empty. */
export const SKILL_DESCRIPTION_MAX_CHARS = 160;
/** Longest skill text (its steps), in characters. The text is required. */
export const SKILL_BODY_MAX_CHARS = 4000;
/** Most skills Settings keeps. */
export const SKILLS_MAX_TOTAL = 30;
/** Most skills one Dispatch conversation attaches. */
export const SKILLS_MAX_ATTACHED = 8;

/** The fields of a skill form that can be wrong. A null entry is a valid field. */
export interface SkillFieldErrors {
  name: string | null;
  description: string | null;
  body: string | null;
}

/** Characters as the backend counts them: Unicode scalar values, not UTF-16 units. */
export function charCount(text: string): number {
  return Array.from(text).length;
}

/** Two skill names clash when they are equal ignoring case, as the backend compares them. */
export function sameSkillName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * The problem with each field of a skill form, checked the way the backend checks it. `skills` are the saved
 * skills; `editingId` is the skill being edited, which does not clash with its own name.
 */
export function skillFieldErrors(
  input: Pick<DispatchSkillInput, "name" | "description" | "body">,
  skills: readonly DispatchSkill[] = [],
  editingId: string | null = null,
): SkillFieldErrors {
  const name = input.name.trim();
  const description = input.description.trim();
  const body = input.body.trim();
  return {
    name: nameError(name, skills, editingId),
    description:
      charCount(description) > SKILL_DESCRIPTION_MAX_CHARS
        ? `A skill description can be at most ${SKILL_DESCRIPTION_MAX_CHARS} characters.`
        : null,
    body: bodyError(body),
  };
}

function nameError(
  name: string,
  skills: readonly DispatchSkill[],
  editingId: string | null,
): string | null {
  if (name === "") return "A skill needs a name.";
  if (charCount(name) > SKILL_NAME_MAX_CHARS) {
    return `A skill name can be at most ${SKILL_NAME_MAX_CHARS} characters.`;
  }
  const clash = skills.some((skill) => skill.id !== editingId && sameSkillName(skill.name, name));
  return clash ? `A skill named "${name}" already exists.` : null;
}

function bodyError(body: string): string | null {
  if (body === "") return "A skill needs its text (the steps to follow).";
  if (charCount(body) > SKILL_BODY_MAX_CHARS) {
    return `A skill's text can be at most ${SKILL_BODY_MAX_CHARS} characters.`;
  }
  return null;
}

/** True when no field of the form has a problem. */
export function skillFormIsValid(errors: SkillFieldErrors): boolean {
  return errors.name === null && errors.description === null && errors.body === null;
}

/** True when Settings can keep one more skill. */
export function canAddSkill(savedCount: number): boolean {
  return savedCount < SKILLS_MAX_TOTAL;
}

/** True when a conversation can attach one more skill. */
export function canAttachSkill(attachedCount: number): boolean {
  return attachedCount < SKILLS_MAX_ATTACHED;
}
