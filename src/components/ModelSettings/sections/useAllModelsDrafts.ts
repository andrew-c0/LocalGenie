import { useState } from "react";
import {
  canSaveDrafts,
  type DraftPart,
  type SaveFailure,
  saveOutcome,
} from "../../../utils/allModelsDrafts";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import type { CompactionDraft } from "../../settings/CompactionGroup/useCompactionDraft";
import { useCompactionDraft } from "../../settings/CompactionGroup/useCompactionDraft";
import type { DispatchSamplingDraft } from "../../settings/DispatchSamplingGroup/useDispatchSamplingDraft";
import { useDispatchSamplingDraft } from "../../settings/DispatchSamplingGroup/useDispatchSamplingDraft";
import type { RamHeadroomDraft } from "../../settings/RamHeadroomGroup/useRamHeadroomDraft";
import { useRamHeadroomDraft } from "../../settings/RamHeadroomGroup/useRamHeadroomDraft";

export interface AllModelsDrafts {
  memory: RamHeadroomDraft;
  compaction: CompactionDraft;
  dispatch: DispatchSamplingDraft;
  /** The labels of the parts that differ from their saved value, in order. Empty when all is saved. */
  unsavedLabels: string[];
  canSave: boolean;
  saving: boolean;
  /** Saves the changed parts, one after another, and toasts the outcome. */
  save: () => Promise<void>;
  /** Puts every part back to its default in the drafts. Nothing is saved. */
  resetToDefaults: () => void;
}

/** The three "For all models" drafts as one: one Save for the card, and one reset. */
export function useAllModelsDrafts(): AllModelsDrafts {
  const memory = useRamHeadroomDraft();
  const compaction = useCompactionDraft();
  const dispatch = useDispatchSamplingDraft();
  const [saving, setSaving] = useState(false);

  const parts: DraftPart[] = [memory, compaction, dispatch];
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
    memory,
    compaction,
    dispatch,
    unsavedLabels: changed.map((part) => part.label),
    canSave: canSaveDrafts(parts, saving),
    saving,
    save,
    resetToDefaults: () => {
      for (const part of parts) part.resetToDefaults();
    },
  };
}
