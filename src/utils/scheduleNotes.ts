import type { DispatchSchedule, DispatchTask } from "../types";
import { isBusy } from "./dispatchTask";

/** Whether a schedule's "Clear notes" can run, and the reason it cannot. */
export interface ClearNotesState {
  canClear: boolean;
  /** Why it is off, shown as the menu item's tooltip. Null when it can run. */
  reason: string | null;
}

/** The conversation a schedule's last run started, when it is still in the list. */
export function lastTaskOf<T extends Pick<DispatchTask, "id">>(
  tasks: readonly T[],
  schedule: Pick<DispatchSchedule, "lastTaskId">,
): T | undefined {
  if (schedule.lastTaskId === null) return undefined;
  return tasks.find((task) => task.id === schedule.lastTaskId);
}

/**
 * Whether the notes the schedule carries into its next run can be cleared. The notes are those of its last
 * conversation (the scheduler reads them at each run), so that conversation must hold notes and must not be queued or
 * running: its notes would change under the run.
 */
export function clearNotesStateOf(
  lastTask: Pick<DispatchTask, "notes" | "status"> | undefined,
): ClearNotesState {
  if (lastTask === undefined || lastTask.notes.trim() === "") {
    return { canClear: false, reason: "There are no notes to clear." };
  }
  if (isBusy(lastTask.status)) {
    return {
      canClear: false,
      reason:
        "The last conversation of this schedule is queued or running. Clear the notes when it stops.",
    };
  }
  return { canClear: true, reason: null };
}

/** The confirmation text: what goes, what stays, and that it cannot be undone. */
export function clearNotesMessage(scheduleName: string): string {
  return `Clear the notes that "${scheduleName}" carries into its next run? The notes are deleted and cannot be undone. The runs and messages stay.`;
}
