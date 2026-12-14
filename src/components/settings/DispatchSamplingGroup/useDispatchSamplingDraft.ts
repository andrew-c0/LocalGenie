import { useEffect, useRef, useState } from "react";
import * as db from "../../../services/database";
import { createAutoSaver } from "../../../utils/autoSave";
import {
  DISPATCH_SAMPLING_DEFAULTS,
  type DispatchSampling,
  type DispatchSamplingKey,
  dispatchFieldProblem,
} from "../../../utils/dispatchSampling";
import { errorMessage } from "../../../utils/errorMessage";
import { createSerialQueue } from "../../../utils/serialQueue";
import { withProblem } from "../../../utils/settingProblems";
import { toast } from "../../../utils/toast";

/** The writes of the Dispatch profile run one at a time, in the order they were made. */
const saveQueue = createSerialQueue();

/** The pause after the last change to a slider or a number before the profile is written. */
const SETTLE_DELAY_MS = 400;

/** Why a field's typed value is not saved, by field. */
export type DispatchProblems = Partial<Record<DispatchSamplingKey, string>>;

export interface DispatchSamplingDraft {
  /** The saved profile once it loads, else null. */
  profile: DispatchSampling | null;
  problems: DispatchProblems;
  /** Sets one field after checking it. A value that fails the check shows its problem and is not saved. */
  setNumber: (key: DispatchSamplingKey, value: number | null) => void;
  /** Puts the profile back to its defaults and saves at once. */
  resetToDefaults: () => void;
}

/** The Dispatch profile (sampling and context window), saved as it changes. Nothing waits for a Save button. */
export function useDispatchSamplingDraft(): DispatchSamplingDraft {
  const [profile, setProfile] = useState<DispatchSampling | null>(null);
  const [problems, setProblems] = useState<DispatchProblems>({});
  // The latest profile, so two changes in a row build on each other.
  const latest = useRef<DispatchSampling | null>(null);
  const [saver] = useState(() =>
    createAutoSaver<DispatchSampling>({
      write: db.saveDispatchSampling,
      delayMs: SETTLE_DELAY_MS,
      queue: saveQueue,
      onError: (err) => toast.error("Dispatch settings not saved", errorMessage(err)),
    }),
  );

  useEffect(() => {
    db.loadDispatchSampling()
      .then((saved) => {
        latest.current = saved;
        setProfile(saved);
      })
      .catch((err: unknown) => console.error("Failed to load Dispatch sampling:", err));
  }, []);

  // Leaving the page writes a change that still waits.
  useEffect(() => () => saver.flush(), [saver]);

  const setNumber = (key: DispatchSamplingKey, value: number | null) => {
    const problem = dispatchFieldProblem(key, value);
    setProblems((prev) => withProblem(prev, key, problem));
    const base = latest.current;
    if (problem !== null || base === null) return;
    const next: DispatchSampling = { ...base, [key]: value ?? undefined };
    latest.current = next;
    setProfile(next);
    saver.schedule(next);
  };

  return {
    profile,
    problems,
    setNumber,
    resetToDefaults: () => {
      const next = { ...DISPATCH_SAMPLING_DEFAULTS };
      latest.current = next;
      setProfile(next);
      setProblems({});
      saver.commit(next);
    },
  };
}
