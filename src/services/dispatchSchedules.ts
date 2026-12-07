import { invoke } from "@tauri-apps/api/core";
import type { DispatchSchedule, DispatchScheduleInput, DispatchScheduleRun } from "../types";

/** Every Dispatch schedule, oldest first. */
export function listDispatchSchedules(): Promise<DispatchSchedule[]> {
  return invoke("dispatch_schedule_list");
}

/** Creates a schedule (a null id) or updates the one with the id. Resolves with the saved schedule; rejects with the reason. */
export function saveDispatchSchedule(schedule: DispatchScheduleInput): Promise<DispatchSchedule> {
  return invoke("dispatch_schedule_save", { schedule });
}

/** Removes a schedule. The conversations it started stay in Dispatch. */
export function deleteDispatchSchedule(id: string): Promise<void> {
  return invoke("dispatch_schedule_delete", { id });
}

/** Records what a run did: its time, the next due time, the conversation it started and the outcome. Resolves with the schedule. */
export function recordDispatchScheduleRun(run: DispatchScheduleRun): Promise<DispatchSchedule> {
  return invoke("dispatch_schedule_record_run", {
    id: run.id,
    lastRunAt: run.lastRunAt,
    nextRunAt: run.nextRunAt,
    lastTaskId: run.lastTaskId,
    outcome: run.outcome,
  });
}
