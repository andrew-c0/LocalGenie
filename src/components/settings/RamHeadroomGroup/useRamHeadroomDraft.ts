import { useEffect, useState } from "react";
import { getRamHeadroomPercent, saveRamHeadroomPercent } from "../../../services/ramHeadroom";
import type { DraftPart } from "../../../utils/allModelsDrafts";
import {
  isValidHeadroom,
  RAM_HEADROOM_DEFAULT,
  RAM_HEADROOM_MESSAGE,
} from "../../../utils/ramHeadroom";

export interface RamHeadroomDraft extends DraftPart {
  /** The percent in the draft, or null until the saved value loads. */
  percent: number | null;
  updatePercent: (percent: number) => void;
}

/** The RAM headroom percent as a draft over the saved value. The composing Save writes it. */
export function useRamHeadroomDraft(): RamHeadroomDraft {
  const [saved, setSaved] = useState<number | null>(null);
  const [percent, setPercent] = useState<number | null>(null);

  useEffect(() => {
    getRamHeadroomPercent()
      .then((value) => {
        setSaved(value);
        setPercent(value);
      })
      .catch((err: unknown) => console.error("Failed to load RAM headroom:", err));
  }, []);

  return {
    label: "Memory",
    percent,
    dirty: saved !== null && percent !== null && percent !== saved,
    problem: percent !== null && !isValidHeadroom(percent) ? RAM_HEADROOM_MESSAGE : null,
    updatePercent: setPercent,
    resetToDefaults: () => setPercent(RAM_HEADROOM_DEFAULT),
    save: async () => {
      if (!isValidHeadroom(percent)) return;
      await saveRamHeadroomPercent(percent);
      setSaved(percent);
    },
  };
}
