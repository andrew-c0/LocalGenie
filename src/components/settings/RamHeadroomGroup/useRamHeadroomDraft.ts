import { useEffect, useState } from "react";
import { getRamHeadroomPercent, saveRamHeadroomPercent } from "../../../services/ramHeadroom";
import { createAutoSaver } from "../../../utils/autoSave";
import { errorMessage } from "../../../utils/errorMessage";
import { RAM_HEADROOM_DEFAULT } from "../../../utils/ramHeadroom";
import { createSerialQueue } from "../../../utils/serialQueue";
import { toast } from "../../../utils/toast";

/** The writes of the memory setting run one at a time, in the order they were made. */
const saveQueue = createSerialQueue();

/** The pause after the last slider move before the percent is written. */
const SETTLE_DELAY_MS = 400;

export interface RamHeadroomDraft {
  /** The percent shown, or null until the saved value loads. */
  percent: number | null;
  /** Shows a new percent at once and saves it after a short pause. */
  updatePercent: (percent: number) => void;
  /** Puts the percent back to its default and saves it at once. */
  resetToDefaults: () => void;
}

/** The RAM headroom percent, saved as it changes. Nothing waits for a Save button. */
export function useRamHeadroomDraft(): RamHeadroomDraft {
  const [percent, setPercent] = useState<number | null>(null);
  const [saver] = useState(() =>
    createAutoSaver<number>({
      write: saveRamHeadroomPercent,
      delayMs: SETTLE_DELAY_MS,
      queue: saveQueue,
      onError: (err) => toast.error("Memory not saved", errorMessage(err)),
    }),
  );

  useEffect(() => {
    getRamHeadroomPercent()
      .then(setPercent)
      .catch((err: unknown) => console.error("Failed to load RAM headroom:", err));
  }, []);

  // Leaving the page writes a change that still waits.
  useEffect(() => () => saver.flush(), [saver]);

  return {
    percent,
    updatePercent: (next) => {
      setPercent(next);
      saver.schedule(next);
    },
    resetToDefaults: () => {
      setPercent(RAM_HEADROOM_DEFAULT);
      saver.commit(RAM_HEADROOM_DEFAULT);
    },
  };
}
