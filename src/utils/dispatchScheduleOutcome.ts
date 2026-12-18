/**
 * The words a schedule records for its last run. The row shows them as they are, so they say what happened and
 * why, in full sentences. Nothing here is queued: a run that is skipped or missed leaves no pending work.
 */

/** A run that came due while the app was closed or the computer asleep. It is not made up later. */
export const MISSED_OUTCOME = "Missed: the app was closed or asleep at the due time";

/** The previous conversation this schedule started is still working or waiting. */
export const PREVIOUS_WORKING_OUTCOME = "Skipped: the previous run is still working";

/** No model is loaded, and the schedule runs on the loaded model. */
export const NO_MODEL_OUTCOME = "Skipped: no model is loaded";

/** A schedule run skipped for the reason the runner gave (busy chat, no server, and so on). A tool call's skip is `skippedCallOutcome`. */
export function skippedRunOutcome(reason: string): string {
  return `Skipped: ${reason}`;
}

/** The schedule's model is no longer installed, so the run cannot load it. */
export function modelMissingOutcome(modelId: string): string {
  return `Skipped: ${modelId} is no longer installed`;
}

/** The schedule run could not start: the conversation could not be created or its goal could not be sent. A failed tool call is `failedCallOutcome`. */
export function failedRunOutcome(message: string): string {
  return `Could not start: ${message}`;
}

/**
 * A started run. It notes when the conversation waits behind another one, and how many of the schedule's skills
 * were off or deleted and so left out.
 */
export function startedOutcome(queued: boolean, skillsLeftOut: number): string {
  const notes: string[] = [];
  if (queued) notes.push("waiting behind another conversation");
  if (skillsLeftOut > 0) {
    const noun = skillsLeftOut === 1 ? "skill was" : "skills were";
    notes.push(`${skillsLeftOut} ${noun} off or deleted`);
  }
  return notes.length === 0 ? "Started" : `Started (${notes.join("; ")})`;
}
