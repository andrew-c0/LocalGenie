/**
 * The status on the left of a shared save bar (All models, Dispatch): the parts that differ from their
 * saved value, or that everything is saved.
 */
export function draftsStatus(unsavedLabels: string[]): string {
  return unsavedLabels.length === 0 ? "All changes saved" : `Unsaved: ${unsavedLabels.join(", ")}`;
}

/** The status on the left of the per-model save bar. */
export function perModelStatus(model: string, dirty: boolean): string {
  return dirty ? `Saved for ${model}; unsaved changes` : `Saved for ${model}`;
}

/** True when the draft differs from the saved settings. A key with no value counts as unset. */
export function settingsChanged<T extends object>(saved: T, draft: T): boolean {
  return settingsSnapshot(saved) !== settingsSnapshot(draft);
}

function settingsSnapshot(value: object): string {
  const entries = Object.entries(value)
    .filter(([, field]) => field !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify(entries);
}
