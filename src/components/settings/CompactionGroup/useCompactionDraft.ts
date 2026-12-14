import { useEffect, useRef, useState } from "react";
import { getCompactionSettings, saveCompactionSettings } from "../../../services/compaction";
import type { CompactionSettings } from "../../../types";
import { createAutoSaver } from "../../../utils/autoSave";
import { COMPACTION_DEFAULTS } from "../../../utils/compactionSettings";
import { errorMessage } from "../../../utils/errorMessage";
import { createSerialQueue } from "../../../utils/serialQueue";
import { toast } from "../../../utils/toast";

/** The writes of the compaction settings run one at a time, in the order they were made. */
const saveQueue = createSerialQueue();

/** The pause after the last threshold move before it is written. */
const SETTLE_DELAY_MS = 400;

export interface CompactionDraft {
  /** The settings shown, or null until the saved ones load. */
  draft: CompactionSettings | null;
  /** Switches compaction on or off and saves at once. */
  setEnabled: (enabled: boolean) => void;
  /** Sets the threshold and saves it after a short pause. */
  setThresholdPercent: (percent: number) => void;
  /** Puts both settings back to their defaults and saves at once. */
  resetToDefaults: () => void;
}

/** Conversation compaction, saved as it changes. Nothing waits for a Save button. */
export function useCompactionDraft(): CompactionDraft {
  const [draft, setDraft] = useState<CompactionSettings | null>(null);
  // The latest settings, so two changes in a row build on each other.
  const latest = useRef<CompactionSettings | null>(null);
  const [saver] = useState(() =>
    createAutoSaver<CompactionSettings>({
      write: saveCompactionSettings,
      delayMs: SETTLE_DELAY_MS,
      queue: saveQueue,
      onError: (err) => toast.error("Conversation compaction not saved", errorMessage(err)),
    }),
  );

  useEffect(() => {
    getCompactionSettings()
      .then((settings) => {
        latest.current = settings;
        setDraft(settings);
      })
      .catch((err: unknown) => console.error("Failed to load conversation compaction:", err));
  }, []);

  // Leaving the page writes a change that still waits.
  useEffect(() => () => saver.flush(), [saver]);

  /** Sets part of the settings and returns the whole, or null before the saved ones load. */
  const applyPatch = (patch: Partial<CompactionSettings>): CompactionSettings | null => {
    const base = latest.current;
    if (base === null) return null;
    const next = { ...base, ...patch };
    latest.current = next;
    setDraft(next);
    return next;
  };

  return {
    draft,
    setEnabled: (enabled) => {
      const next = applyPatch({ enabled });
      if (next) saver.commit(next);
    },
    setThresholdPercent: (thresholdPercent) => {
      const next = applyPatch({ thresholdPercent });
      if (next) saver.schedule(next);
    },
    resetToDefaults: () => {
      const next = { ...COMPACTION_DEFAULTS };
      latest.current = next;
      setDraft(next);
      saver.commit(next);
    },
  };
}
