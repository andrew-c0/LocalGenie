/** What the page knows once its reads are done, for deciding whether to show the setup steps. */
export interface SetupFacts {
  /** Every read the page makes has finished without a failure. */
  ready: boolean;
  /** Models installed in the GenieX library. */
  installedCount: number;
  /** Things the page shows: items waiting on the user, conversations, activity and active downloads. */
  shownCount: number;
}

/**
 * The setup steps replace the main column only when the page has read everything, no model is installed and there is
 * nothing else to show. While a read runs, or after one failed, the steps stay away, so no empty state flashes.
 */
export function showSetupStepsOf(facts: SetupFacts): boolean {
  return facts.ready && facts.installedCount === 0 && facts.shownCount === 0;
}
