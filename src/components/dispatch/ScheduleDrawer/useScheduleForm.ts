import { useState } from "react";
import { storedVersionOf, useDispatchScheduleStore } from "../../../stores/dispatchScheduleStore";
import { useDispatchSkillStore } from "../../../stores/dispatchSkillStore";
import type { DispatchSchedule, DispatchSkill } from "../../../types";
import {
  draftOf,
  type ScheduleDraft,
  scheduleDraftErrors,
  scheduleInputOf,
} from "../../../utils/dispatchScheduleForm";
import {
  canAddSchedule,
  type ScheduleFieldErrors,
  scheduleFormIsValid,
} from "../../../utils/dispatchScheduleLimits";
import { errorMessage } from "../../../utils/errorMessage";

/** What the schedule form reads and does. */
export interface ScheduleFormState {
  draft: ScheduleDraft;
  /** Changes some of the draft's fields. */
  update: (patch: Partial<ScheduleDraft>) => void;
  errors: ScheduleFieldErrors;
  /** True when the form can be saved: no field has a problem, the app has room and no save is running. */
  canSave: boolean;
  /** True when the draft differs from the schedule as it was opened: closing then asks first. */
  dirty: boolean;
  saving: boolean;
  /** The backend's reason when the save was refused. Null otherwise. */
  saveError: string | null;
  /** The enabled skills, the only ones the form offers. */
  enabledSkills: DispatchSkill[];
  /** Saves the schedule. Calls `onSaved` after it is stored; keeps the form open when it is refused. */
  save: () => Promise<void>;
}

/**
 * The state of the schedule form: the draft, its problems, and the save. `schedule` is the one being edited, or null
 * for a new one. The save reads the stored schedules for the count limit and the skills that are on.
 */
export function useScheduleForm(
  schedule: DispatchSchedule | null,
  onSaved: () => void,
): ScheduleFormState {
  const saveSchedule = useDispatchScheduleStore((s) => s.save);
  const savedCount = useDispatchScheduleStore((s) => s.schedules.length);
  const skills = useDispatchSkillStore((s) => s.skills);
  const [initial] = useState<ScheduleDraft>(() => draftOf(schedule));
  const [draft, setDraft] = useState<ScheduleDraft>(initial);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const errors = scheduleDraftErrors(draft);
  const countFull = schedule === null && !canAddSchedule(savedCount);
  const canSave = scheduleFormIsValid(errors) && !countFull && !saving;
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const update = (patch: Partial<ScheduleDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);
    try {
      const current = schedule === null ? null : storedVersionOf(schedule);
      await saveSchedule(scheduleInputOf(draft, current, Date.now()));
      onSaved();
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return {
    draft,
    update,
    errors,
    canSave,
    dirty,
    saving,
    saveError,
    enabledSkills: skills.filter((skill) => skill.enabled),
    save,
  };
}
