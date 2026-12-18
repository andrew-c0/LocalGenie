/**
 * Runs `clear` once `save` has settled, or right away when there is nothing to save (`save` is null). A save that
 * fails still lets `clear` run, so a stream never stays open because its reply could not be stored.
 */
export function clearAfterSave(save: Promise<unknown> | null, clear: () => void): void {
  if (save === null) {
    clear();
    return;
  }
  save.then(clear, clear);
}
