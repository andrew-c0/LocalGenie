import type { DispatchSchedule } from "../types";
import { describeRecurrence, describeScheduleTime, parseRecurrence } from "./dispatchSchedule";
import { shortName } from "./format";
import { conversationKeepLabel } from "./scheduledRun";

/** The part of a skill the details read: its id and name. */
export interface SkillName {
  id: string;
  name: string;
}

/** One line of a schedule's details: its label and its value. */
export interface ScheduleDetailRow {
  label: string;
  value: string;
}

/** The skill names of a schedule, in its order. A skill that no longer exists reads as removed. "None" when there are none. */
export function skillNamesOf(skillIds: readonly string[], skills: readonly SkillName[]): string {
  if (skillIds.length === 0) return "None";
  return skillIds
    .map((id) => skills.find((skill) => skill.id === id)?.name ?? "Removed skill")
    .join(", ");
}

/** The model a schedule's conversations run on, as text. */
export function scheduleModelOf(modelId: string | null): string {
  return modelId === null ? "The model that is loaded" : shortName(modelId);
}

/** When the schedule next runs, in words: off, not set yet, or its due time. */
function nextRunTextOf(schedule: DispatchSchedule, now: number): string {
  if (!schedule.enabled) return "Off";
  if (schedule.nextRunAt === null) return "Not set yet";
  return describeScheduleTime(schedule.nextRunAt, now);
}

/** When the schedule last ran and what that run did, in words. */
function lastRunTextOf(schedule: DispatchSchedule, now: number): string {
  if (schedule.lastRunAt === null) return "No run yet";
  const when = describeScheduleTime(schedule.lastRunAt, now);
  return schedule.lastOutcome ? `${when}. ${schedule.lastOutcome}` : when;
}

/** The lines of a schedule's details, in the order the expanded schedule shows them. */
export function scheduleDetailRowsOf(
  schedule: DispatchSchedule,
  skills: readonly SkillName[],
  now: number,
): ScheduleDetailRow[] {
  const recurrence = parseRecurrence(schedule.recurrence);
  return [
    {
      label: "Repeats",
      value: recurrence ? describeRecurrence(recurrence) : "Repeat setting cannot be read",
    },
    { label: "Next run", value: nextRunTextOf(schedule, now) },
    {
      label: "Conversations",
      value: conversationKeepLabel(schedule.sameConversation, schedule.useHistory),
    },
    { label: "Goal", value: schedule.goal },
    { label: "Skills", value: skillNamesOf(schedule.skillIds, skills) },
    { label: "Model", value: scheduleModelOf(schedule.modelId) },
    { label: "Memory", value: schedule.useMemory ? "Used" : "Not used" },
    { label: "Last run", value: lastRunTextOf(schedule, now) },
  ];
}
