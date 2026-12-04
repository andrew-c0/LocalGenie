/**
 * The steps of the first-run setup guide: their paths, their labels in the step indicator, and the rules for
 * moving between them. Pure data and functions; the layout reads them and calls the router.
 */

export interface SetupStep {
  path: string;
  /** The label in the step indicator. */
  label: string;
  /** Next stays off until the chat engine is installed. */
  needsChatEngine: boolean;
}

export const SETUP_STEPS: readonly SetupStep[] = [
  { path: "/setup/welcome", label: "Welcome", needsChatEngine: false },
  { path: "/setup/runtime", label: "Engines", needsChatEngine: true },
  { path: "/setup/model", label: "Model", needsChatEngine: false },
];

/** The first step's path, where `/setup` leads. */
export const SETUP_START_PATH = SETUP_STEPS[0]?.path ?? "/setup/welcome";

/** The index of the step at `pathname`, or -1 when the path is not a setup step. */
export function setupStepIndexOf(pathname: string): number {
  return SETUP_STEPS.findIndex((step) => step.path === pathname);
}

/** The path of the step before `index`, or null on the first step. */
export function previousSetupPath(index: number): string | null {
  if (index <= 0) return null;
  return SETUP_STEPS[index - 1]?.path ?? null;
}

/** The path of the step after `index`, or null on the last step (where Next becomes Finish). */
export function nextSetupPath(index: number): string | null {
  if (index < 0 || index >= SETUP_STEPS.length - 1) return null;
  return SETUP_STEPS[index + 1]?.path ?? null;
}

/** True when Next may be used on the step at `index`. A step that needs the chat engine waits for it. */
export function canContinueSetupStep(index: number, chatEngineInstalled: boolean): boolean {
  const step = SETUP_STEPS[index];
  if (!step) return false;
  return !step.needsChatEngine || chatEngineInstalled;
}
