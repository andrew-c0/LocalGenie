/**
 * The named steps of the app's startup reads, their wording, and the rules that pick the step to show.
 * Pure data and functions; `startupStore` records the outcomes and `StartupStatus` draws them.
 */

/** The startup steps, in the order they are shown when more than one is open. */
export const STARTUP_STEP_IDS = ["setup", "conversations", "models", "server"] as const;

export type StartupStepId = (typeof STARTUP_STEP_IDS)[number];

export type StartupStepStatus = "pending" | "running" | "done" | "failed";

export interface StartupStepState {
  status: StartupStepStatus;
  /** The technical error text of a failed step, kept for the status view and the store. */
  error: string | null;
}

export type StartupSteps = Record<StartupStepId, StartupStepState>;

/** The step as the status view shows it: the wording while it runs, and the failure wording when it failed. */
export interface StartupStepWording {
  running: string;
  failed: string;
}

export const STARTUP_STEP_WORDING: Record<StartupStepId, StartupStepWording> = {
  setup: {
    running: "Checking the first-run setup…",
    failed: "Could not check the first-run setup.",
  },
  conversations: {
    running: "Reading conversations…",
    failed: "Could not read conversations.",
  },
  models: {
    running: "Finding installed models…",
    failed: "Could not find installed models.",
  },
  server: {
    running: "Checking the GenieX server…",
    failed: "Could not check the GenieX server.",
  },
};

const IDLE: StartupStepState = { status: "pending", error: null };

export function initialStartupSteps(): StartupSteps {
  return { setup: IDLE, conversations: IDLE, models: IDLE, server: IDLE };
}

export function markStepRunning(steps: StartupSteps, id: StartupStepId): StartupSteps {
  return { ...steps, [id]: { status: "running", error: null } };
}

export function markStepDone(steps: StartupSteps, id: StartupStepId): StartupSteps {
  return { ...steps, [id]: { status: "done", error: null } };
}

export function markStepFailed(
  steps: StartupSteps,
  id: StartupStepId,
  error: string,
): StartupSteps {
  return { ...steps, [id]: { status: "failed", error } };
}

/** A step the status view shows: one that failed, or one that is running. */
export interface CurrentStartupStep {
  id: StartupStepId;
  status: "running" | "failed";
  error: string | null;
}

/**
 * The step to show: the first failed one (its error must not be hidden by a step still running), else the
 * first running one. Null when nothing is running or failed.
 */
export function currentStartupStep(steps: StartupSteps): CurrentStartupStep | null {
  const failed = STARTUP_STEP_IDS.find((id) => steps[id].status === "failed");
  if (failed) return { id: failed, status: "failed", error: steps[failed].error };

  const running = STARTUP_STEP_IDS.find((id) => steps[id].status === "running");
  if (running) return { id: running, status: "running", error: null };

  return null;
}

/** The sentence for a step the status view shows. */
export function startupStepText(current: CurrentStartupStep): string {
  const wording = STARTUP_STEP_WORDING[current.id];
  return current.status === "failed" ? wording.failed : wording.running;
}
