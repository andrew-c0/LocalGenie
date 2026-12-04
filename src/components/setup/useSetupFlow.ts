import { useLocation, useNavigate } from "react-router-dom";
import { useModelStore } from "../../stores/modelStore";
import { useSetupStore } from "../../stores/setupStore";
import {
  canContinueSetupStep,
  nextSetupPath,
  previousSetupPath,
  SETUP_STEPS,
  type SetupStep,
  setupStepIndexOf,
} from "../../utils/setupSteps";

/** Where the setup guide stands and what its bottom bar can do. */
export interface SetupFlow {
  steps: readonly SetupStep[];
  stepIndex: number;
  /** Next (or Finish on the last step) may be used. */
  canContinue: boolean;
  isLast: boolean;
  /** Null on the first step. */
  back: (() => void) | null;
  /** Next on every step but the last. */
  next: () => void;
  /** Finish on the last step, and Skip on every step: both end the guide. */
  finish: () => void;
}

/**
 * The setup guide's navigation. The current step comes from the path, so the browser's own history and a
 * deep link agree. Finish and Skip record the setup as done (`setupStore.complete`) and open the overview.
 */
export function useSetupFlow(): SetupFlow {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const geniexInstalled = useModelStore((s) => s.cliInstalled) === true;
  const complete = useSetupStore((s) => s.complete);

  const stepIndex = Math.max(0, setupStepIndexOf(pathname));
  const previous = previousSetupPath(stepIndex);
  const next = nextSetupPath(stepIndex);

  const finish = () => {
    void complete();
    navigate("/");
  };

  return {
    steps: SETUP_STEPS,
    stepIndex,
    canContinue: canContinueSetupStep(stepIndex, geniexInstalled),
    isLast: next === null,
    back: previous ? () => navigate(previous) : null,
    next: () => {
      if (next) navigate(next);
    },
    finish,
  };
}
