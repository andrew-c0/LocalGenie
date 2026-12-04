import { useEffect, useState } from "react";
import { getCompactionSettings, saveCompactionSettings } from "../../../services/compaction";
import type { CompactionSettings } from "../../../types";
import type { DraftPart } from "../../../utils/allModelsDrafts";
import { COMPACTION_DEFAULTS } from "../../../utils/compactionSettings";

export interface CompactionDraft extends DraftPart {
  /** The settings in the draft, or null until the saved ones load. */
  draft: CompactionSettings | null;
  updateDraft: (patch: Partial<CompactionSettings>) => void;
}

/** Conversation compaction as a draft over the saved settings. The composing Save writes it. */
export function useCompactionDraft(): CompactionDraft {
  const [saved, setSaved] = useState<CompactionSettings | null>(null);
  const [draft, setDraft] = useState<CompactionSettings | null>(null);

  useEffect(() => {
    getCompactionSettings()
      .then((settings) => {
        setSaved(settings);
        setDraft(settings);
      })
      .catch((err: unknown) => console.error("Failed to load conversation compaction:", err));
  }, []);

  const dirty =
    saved !== null &&
    draft !== null &&
    (draft.enabled !== saved.enabled || draft.thresholdPercent !== saved.thresholdPercent);

  return {
    label: "Conversation compaction",
    draft,
    dirty,
    problem: null,
    updateDraft: (patch) => setDraft((current) => (current ? { ...current, ...patch } : current)),
    resetToDefaults: () => setDraft({ ...COMPACTION_DEFAULTS }),
    save: async () => {
      if (!draft) return;
      await saveCompactionSettings(draft);
      setSaved(draft);
    },
  };
}
