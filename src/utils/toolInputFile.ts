import type { AttachmentKind, AttachmentRef, Message } from "../types";

/**
 * Pure rules for a file a tool reads: which types it may be (by extension), and how its path is matched against the
 * files of the same kind the conversation holds (attachments, and the files a tool row shows). No state and no I/O
 * here; the services read the conversation and pass it in.
 */

/** What a tool may read of one kind of file: the attachment kind, the extensions, and the sentence for any other type. */
export interface InputFileRule {
  kind: AttachmentKind;
  /** The extensions allowed, in lower case and without the dot. */
  extensions: readonly string[];
  /** The sentence the model reads for a path of another type. */
  notAllowedText: (path: string) => string;
}

/** The text the model reads, and the user sees, when a picture is not PNG or JPG and so cannot be read. */
export const NOT_PICTURE_TEXT = "Only PNG or JPG pictures can be read.";

/** The pictures the OCR tool reads: PNG and JPG. */
export const PICTURE_INPUT_RULE: InputFileRule = {
  kind: "image",
  extensions: ["png", "jpg", "jpeg"],
  notAllowedText: (path) => `${NOT_PICTURE_TEXT} ${path.trim()} is not one.`,
};

/** The text the model reads when a picture to change or enlarge is not PNG or JPG. */
export const NOT_EDITABLE_PICTURE_TEXT = "Only PNG or JPG pictures can be used here.";

/** The pictures the edit and upscale tools change: the same types as the OCR tool, with wording for changing them. */
export const PICTURE_EDIT_INPUT_RULE: InputFileRule = {
  kind: "image",
  extensions: PICTURE_INPUT_RULE.extensions,
  notAllowedText: (path) => `${NOT_EDITABLE_PICTURE_TEXT} ${path.trim()} is not one.`,
};

/** True for a name or path that ends in one of the extensions, in any letter case. */
export function hasExtension(name: string, extensions: readonly string[]): boolean {
  const lower = name.trim().toLowerCase();
  return extensions.some((extension) => lower.endsWith(`.${extension}`));
}

/** The sentence for a path the rule does not allow, or null when its type is allowed. */
export function inputTypeProblem(path: string, rule: InputFileRule): string | null {
  return hasExtension(path, rule.extensions) ? null : rule.notAllowedText(path);
}

/** A path as the matching compares it: trimmed, `/` read as `\`, and lower case (Windows paths ignore case). */
export function comparablePath(path: string): string {
  return path.trim().replace(/\//g, "\\").toLowerCase();
}

/**
 * The files of one kind a conversation holds: the attachments of its messages, and the files a tool row displays (for
 * example a picture `generate_image` made). Only entries with a path count, since a path is what a tool reads.
 */
export function conversationFiles(
  messages: readonly Message[],
  kind: AttachmentKind,
): AttachmentRef[] {
  const refs: AttachmentRef[] = [];
  for (const message of messages) {
    refs.push(...(message.attachments ?? []), ...(message.toolRecord?.displayAttachments ?? []));
  }
  return refs.filter((ref) => ref.kind === kind && Boolean(ref.path));
}

/** True for a path with no folder in it: a bare file name such as `ocr-1.png`. */
export function isBareFileName(path: string): boolean {
  return !path.trim().includes("\\") && !path.trim().includes("/");
}

/**
 * The stored path of the latest file of `kind` whose name, or whose path's last part, equals the bare file name `name`
 * (case ignored). Null when none has that name.
 */
function latestNamedPath(name: string, files: AttachmentRef[]): string | null {
  const wanted = comparablePath(name);
  let found: string | null = null;
  for (const ref of files) {
    if (!ref.path) continue;
    const lastPart = comparablePath(ref.path).split("\\").pop();
    if (comparablePath(ref.name) === wanted || lastPart === wanted) found = ref.path;
  }
  return found;
}

/**
 * The stored path of the conversation's file of `kind` that `path` names, or null when no such file of the
 * conversation names it. A full path is compared with `comparablePath`. A bare file name matches the name or the last
 * part of the path of exactly one file, or, when several share it, the latest of them.
 */
export function conversationFilePath(
  path: string,
  messages: readonly Message[],
  kind: AttachmentKind,
): string | null {
  const files = conversationFiles(messages, kind);
  if (isBareFileName(path)) return latestNamedPath(path, files);
  const wanted = comparablePath(path);
  for (const ref of files) {
    if (ref.path && comparablePath(ref.path) === wanted) return ref.path;
  }
  return null;
}
