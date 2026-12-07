import { useEffect, useState } from "react";
import * as db from "../../../services/database";
import type { DraftPart } from "../../../utils/allModelsDrafts";
import {
  DISPATCH_SAMPLING_DEFAULTS,
  type DispatchSampling,
  dispatchSamplingProblem,
  sameDispatchSampling,
} from "../../../utils/dispatchSampling";

export interface DispatchSamplingDraft extends DraftPart {
  draft: DispatchSampling;
  updateDraft: (patch: Partial<DispatchSampling>) => void;
}

/** The saved Dispatch profile (sampling and context window) as an editable draft. The tab's Save writes it. */
export function useDispatchSamplingDraft(): DispatchSamplingDraft {
  const [saved, setSaved] = useState<DispatchSampling | null>(null);
  const [draft, setDraft] = useState<DispatchSampling>(DISPATCH_SAMPLING_DEFAULTS);

  useEffect(() => {
    db.loadDispatchSampling()
      .then((profile) => {
        setSaved(profile);
        setDraft(profile);
      })
      .catch((err: unknown) => console.error("Failed to load Dispatch sampling:", err));
  }, []);

  return {
    label: "Dispatch settings",
    draft,
    dirty: saved !== null && !sameDispatchSampling(saved, draft),
    problem: dispatchSamplingProblem(draft),
    updateDraft: (patch) => setDraft((current) => ({ ...current, ...patch })),
    resetToDefaults: () => setDraft({ ...DISPATCH_SAMPLING_DEFAULTS }),
    save: async () => {
      await db.saveDispatchSampling(draft);
      setSaved(draft);
    },
  };
}
