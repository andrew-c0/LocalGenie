/**
 * Pure keyboard rules of the segmented control: which button the arrow keys move focus to, and which
 * button is in the Tab order. No DOM here; the control applies the result.
 */

/**
 * The index the focus moves to for a key, or null for a key that does not move it. Left and Up go back,
 * Right and Down go on; both wrap at the ends and skip disabled buttons. Home and End go to the first and
 * last enabled button. `enabled` has one flag per button.
 */
export function nextSegmentIndex(
  current: number,
  key: string,
  enabled: readonly boolean[],
): number | null {
  const count = enabled.length;
  if (count <= 0) return null;
  const step = (direction: 1 | -1): number | null => {
    for (let offset = 1; offset <= count; offset++) {
      const candidate = (((current + direction * offset) % count) + count) % count;
      if (enabled[candidate]) return candidate;
    }
    return null;
  };
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return step(1);
    case "ArrowLeft":
    case "ArrowUp":
      return step(-1);
    case "Home": {
      const first = enabled.indexOf(true);
      return first === -1 ? null : first;
    }
    case "End": {
      const last = enabled.lastIndexOf(true);
      return last === -1 ? null : last;
    }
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
