/** What a file drop on a tool means: the one file to use, a refusal with its reason, or nothing dropped. */
export type DropOutcome =
  | { kind: "none" }
  | { kind: "accept"; path: string }
  | { kind: "reject"; message: string };

/** The refusals a tool can give a drop. */
export interface DropCopy {
  /** More than one file was dropped. */
  tooMany: string;
  /** The one file is not a type the tool takes. */
  unsupported: string;
}

/**
 * Decides what a drop means for a tool that takes one file. Several files are refused, and so is a file the tool
 * does not accept (`isAccepted`, the same extensions as the tool's file picker).
 */
export function classifyDrop(
  paths: string[],
  isAccepted: (path: string) => boolean,
  copy: DropCopy,
): DropOutcome {
  if (paths.length === 0) return { kind: "none" };
  if (paths.length > 1) return { kind: "reject", message: copy.tooMany };
  const [path] = paths;
  if (path === undefined) return { kind: "none" };
  if (!isAccepted(path)) return { kind: "reject", message: copy.unsupported };
  return { kind: "accept", path };
}
