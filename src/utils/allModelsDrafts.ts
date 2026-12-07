/** One draft in "For all models": whether it changed, whether it can be saved, and how it is saved. */
export interface DraftPart {
  /** The section's name, used in the footer and in the toasts. */
  label: string;
  /** The draft differs from the saved value. */
  dirty: boolean;
  /** Why the draft cannot be saved, or null when it can. */
  problem: string | null;
  /** Writes the draft. Throws when the write fails. */
  save: () => Promise<void>;
  /** Puts the draft back to its default. Nothing is saved. */
  resetToDefaults: () => void;
}

/** Save is possible when something changed, every changed part is valid, and no save is running. */
export function canSaveDrafts(
  parts: Pick<DraftPart, "dirty" | "problem">[],
  saving: boolean,
): boolean {
  const changed = parts.filter((part) => part.dirty);
  return !saving && changed.length > 0 && changed.every((part) => part.problem === null);
}

/** "Memory", "Memory and Conversation compaction", or "Memory, Conversation compaction and Dispatch settings". */
export function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

export interface SaveFailure {
  label: string;
  message: string;
}

export type SaveOutcome =
  | { kind: "success"; title: string }
  | { kind: "error"; title: string; body: string };

/** The toast for one save run: a success naming what was saved, or an error naming what failed and why. */
export function saveOutcome(saved: string[], failures: SaveFailure[]): SaveOutcome {
  if (failures.length === 0) {
    return { kind: "success", title: `Saved ${joinLabels(saved)}` };
  }
  return {
    kind: "error",
    title: `Could not save ${joinLabels(failures.map((failure) => failure.label))}`,
    body: failures.map((failure) => `${failure.label}: ${failure.message}`).join("; "),
  };
}
