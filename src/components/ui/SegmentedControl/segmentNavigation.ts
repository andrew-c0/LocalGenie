/**
 * Pure keyboard rules of the segmented control: which button the arrow keys move focus to, and which
 * button is in the Tab order. No DOM here; the control applies the result.
 */

/**
 * The index the focus moves to for a key, or null for a key that does not move it. Left and Up go back,
 * Right and Down go on; both wrap at the ends. Home and End go to the first and last button.
 */
export function nextSegmentIndex(current: number, key: string, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (current + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (((current - 1) % count) + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/**
 * The index of the button in the Tab order: the selected value's button. When the selected value is not
 * one of the options, the first button takes the Tab stop so the group stays reachable.
 */
export function tabStopIndex<T>(values: readonly T[], selected: T): number {
  const index = values.indexOf(selected);
  return index === -1 ? 0 : index;
}
