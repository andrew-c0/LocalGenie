/**
 * The first-run decision: whether the setup guide opens at startup. Pure, so the rules are tested without
 * the database or the runtime list.
 */

/** What the startup check does: open the setup guide, leave the app as it is, or mark the setup done silently. */
export type FirstRunAction = "show" | "skip" | "markDone";

export interface FirstRunFacts {
  /** The saved setup preference: null when it was never written (a fresh install or an older one). */
  completed: boolean | null;
  /** The GenieX CLI is installed. */
  geniexInstalled: boolean;
  /** At least one chat model is downloaded to this device. */
  chatModelDownloaded: boolean;
}

/**
 * A saved preference, either way, means the guide has already been decided: it does not open again.
 * Without one, an install that already has GenieX and a downloaded model is an existing user, so the
 * guide is marked done without a word. Anything else is a fresh install and the guide opens.
 */
export function firstRunAction(facts: FirstRunFacts): FirstRunAction {
  if (facts.completed !== null) return "skip";
  if (facts.geniexInstalled && facts.chatModelDownloaded) return "markDone";
  return "show";
}
