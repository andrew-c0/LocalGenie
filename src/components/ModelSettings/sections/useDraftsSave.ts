import { useState } from "react";
import {
  canSaveDrafts,
  type DraftPart,
  type SaveFailure,
  saveOutcome,
} from "../../../utils/allModelsDrafts";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";

/** One save for a group of drafts: what differs, whether it can be saved, and the save itself. */
export interface DraftsSave {
  /** The labels of the parts that differ from their saved value, in order. Empty when all is saved. */
  unsavedLabels: string[];
  canSave: boolean;
  saving: boolean;
  /** Saves the changed parts, one after another, and toasts the outcome. */
  save: () => Promise<void>;
  /** Puts every part back to its default in the drafts. Nothing is saved. */
  resetToDefaults: () => void;
}

/** The save of a group of drafts. A part that fails does not stop the others; the toast names what failed and why. */
export function useDraftsSave(parts: DraftPart[]): DraftsSave {
  const [saving, setSaving] = useState(false);
  const changed = parts.filter((part) => part.dirty);

  const save = async () => {
    setSaving(true);
    const saved: string[] = [];
    const failures: SaveFailure[] = [];
    for (const part of changed) {
      try {
        await part.save();
        saved.push(part.label);
      } catch (err) {
        failures.push({ label: part.label, message: errorMessage(err) });
      }
    }
    setSaving(false);
    const outcome = saveOutcome(saved, failures);
    if (outcome.kind === "success") toast.success(outcome.title);
    else toast.error(outcome.title, outcome.body);
  };

  return {
    unsavedLabels: changed.map((part) => part.label),
    canSave: canSaveDrafts(parts, saving),
    saving,
    save,
    resetToDefaults: () => {
      for (const part of parts) part.resetToDefaults();
    },
  };
}
