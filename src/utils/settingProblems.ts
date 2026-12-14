/** The bounds of a number setting, and how its message names it. */
export interface NumberRange {
  /** The setting's name, as the message gives it. */
  label: string;
  min: number;
  max: number;
  /** True when only a whole number is allowed (a count, a token limit). */
  whole?: boolean;
}

/**
 * Why a typed number cannot be saved, or null when it can. An empty value is valid only for an optional setting,
 * where it unsets the setting. A number outside the range, or a fraction where a whole number is needed, is not
 * valid. The value is never clamped: the message tells the user what to type instead.
 */
export function numberProblem(
  range: NumberRange,
  value: number | null,
  optional: boolean,
): string | null {
  if (value === null) {
    return optional ? null : `Enter a number from ${range.min} to ${range.max}.`;
  }
  if (!Number.isFinite(value)) return `Enter a number from ${range.min} to ${range.max}.`;
  if (range.whole && !Number.isInteger(value)) {
    return `${range.label} must be a whole number from ${range.min} to ${range.max}.`;
  }
  if (value < range.min || value > range.max) {
    return `${range.label} must be between ${range.min} and ${range.max}.`;
  }
  return null;
}

/** A copy of the problems with one key set to a message, or cleared when the message is null. */
export function withProblem<K extends string>(
  problems: Partial<Record<K, string>>,
  key: K,
  problem: string | null,
): Partial<Record<K, string>> {
  const next = { ...problems };
  if (problem === null) {
    delete next[key];
  } else {
    next[key] = problem;
  }
  return next;
}
