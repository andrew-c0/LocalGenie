import { create } from "zustand";
import {
  deleteDispatchSchedule,
  listDispatchSchedules,
  recordDispatchScheduleRun,
  saveDispatchSchedule,
} from "../services/dispatchSchedules";
import type { DispatchSchedule, DispatchScheduleInput, DispatchScheduleRun } from "../types";

interface DispatchScheduleState {
  /** Every Dispatch schedule, oldest first. Empty until loaded. */
  schedules: DispatchSchedule[];
  /** True once the list has been read. */
  loaded: boolean;
  /** The load failure, kept as the raw error. Null when the last load worked or has not failed. */
  loadError: unknown;
  /** Reads the schedule list. Safe to call again to retry. */
  load: () => Promise<void>;
  /** Creates or updates a schedule and puts it into the list. Rejects with the backend's reason when it is not saved. */
  save: (input: DispatchScheduleInput) => Promise<DispatchSchedule>;
  /** Removes a schedule from the list. Rejects when it cannot be removed. */
  remove: (id: string) => Promise<void>;
  /** Stores what a run did and shows the schedule as the backend returns it. Rejects when it is not saved. */
  recordRun: (run: DispatchScheduleRun) => Promise<DispatchSchedule>;
}

/** Orders by creation, oldest first, as the backend lists them. */
function oldestFirst(a: DispatchSchedule, b: DispatchSchedule): number {
  return a.createdAt - b.createdAt;
}

/** The list with `schedule` in place of the one with its id, or with it added when it is new. Oldest first. */
export function withSchedule(
  schedules: readonly DispatchSchedule[],
  schedule: DispatchSchedule,
): DispatchSchedule[] {
  const others = schedules.filter((item) => item.id !== schedule.id);
  return [...others, schedule].sort(oldestFirst);
}

/** The list without the schedule with this id. */
export function withoutSchedule(
  schedules: readonly DispatchSchedule[],
  id: string,
): DispatchSchedule[] {
  return schedules.filter((item) => item.id !== id);
}

/**
 * The Dispatch schedules the Schedules page edits and the scheduler reads. A run is recorded here, so the list shows
 * the last outcome and the next due time.
 */
export const useDispatchScheduleStore = create<DispatchScheduleState>((set, get) => ({
  schedules: [],
  loaded: false,
  loadError: null,

  load: async () => {
    try {
      const schedules = await listDispatchSchedules();
      set({ schedules: [...schedules].sort(oldestFirst), loaded: true, loadError: null });
    } catch (err) {
      console.warn("[dispatch] Could not load the schedules:", err);
      set({ loadError: err });
    }
  },

  save: async (input) => {
    const saved = await saveDispatchSchedule(input);
    set({ schedules: withSchedule(get().schedules, saved) });
    return saved;
  },

  remove: async (id) => {
    await deleteDispatchSchedule(id);
    set({ schedules: withoutSchedule(get().schedules, id) });
  },

  recordRun: async (run) => {
    const updated = await recordDispatchScheduleRun(run);
    set({ schedules: withSchedule(get().schedules, updated) });
    return updated;
  },
}));

/**
 * The schedule as the store holds it now. A run may have moved its due time since a form or a switch read its copy,
 * so a save is built from this, not from the copy it was opened with.
 */
export function storedVersionOf(schedule: DispatchSchedule): DispatchSchedule {
  const current = useDispatchScheduleStore.getState().schedules;
  return current.find((item) => item.id === schedule.id) ?? schedule;
}
