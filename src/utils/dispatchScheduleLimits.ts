import { type Recurrence, recurrenceProblem } from "./dispatchSchedule";
import { charCount } from "./dispatchSkillLimits";

// These mirror the limits the backend checks when it saves a schedule. The form uses them for live counters and
// field messages; the backend checks them again.

/** Longest schedule name, in characters. A name is required. */
export const SCHEDULE_NAME_MAX_CHARS = 60;
/** Longest goal (the first message of each conversation), in characters. A goal is required. */
export const SCHEDULE_GOAL_MAX_CHARS = 4000;
/** Most schedules the app keeps. */
export const SCHEDULES_MAX_TOTAL = 20;
/** Most skills one schedule attaches. */
export const SCHEDULE_SKILLS_MAX = 8;

/** The fields of a schedule form that can be wrong. A null entry is a valid field. */
export interface ScheduleFieldErrors {
  name: string | null;
  goal: string | null;
  recurrence: string | null;
  skills: string | null;
}

/** The values a schedule form checks. */
export interface ScheduleFormValues {
  name: string;
  goal: string;
  recurrence: Recurrence;
  skillCount: number;
}

/** The problem with each field of a schedule form, checked the way the backend checks it. */
export function scheduleFieldErrors(values: ScheduleFormValues): ScheduleFieldErrors {
  const name = values.name.trim();
  const goal = values.goal.trim();
  return {
    name: nameError(name),
    goal: goalError(goal),
    recurrence: recurrenceProblem(values.recurrence),
    skills:
      values.skillCount > SCHEDULE_SKILLS_MAX
        ? `A schedule can use at most ${SCHEDULE_SKILLS_MAX} skills.`
        : null,
  };
}

function nameError(name: string): string | null {
  if (name === "") return "A schedule needs a name.";
  if (charCount(name) > SCHEDULE_NAME_MAX_CHARS) {
    return `A schedule name can be at most ${SCHEDULE_NAME_MAX_CHARS} characters.`;
  }
  return null;
}

function goalError(goal: string): string | null {
  if (goal === "") return "A schedule needs a goal: the message each conversation starts with.";
  if (charCount(goal) > SCHEDULE_GOAL_MAX_CHARS) {
    return `A schedule's goal can be at most ${SCHEDULE_GOAL_MAX_CHARS} characters.`;
  }
  return null;
}

/** True when no field of the form has a problem. */
export function scheduleFormIsValid(errors: ScheduleFieldErrors): boolean {
  return (
    errors.name === null &&
    errors.goal === null &&
    errors.recurrence === null &&
    errors.skills === null
  );
}

/** True when the app can keep one more schedule. */
export function canAddSchedule(savedCount: number): boolean {
  return savedCount < SCHEDULES_MAX_TOTAL;
}

/** True when a schedule can attach one more skill. */
export function canPickScheduleSkill(pickedCount: number): boolean {
  return pickedCount < SCHEDULE_SKILLS_MAX;
}
