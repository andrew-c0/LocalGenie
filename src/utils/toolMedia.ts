import type { AttachmentRef, ToolRecord } from "../types";

/** The kinds a tool can show the user: a picture or a speech clip. Text files are never shown this way. */
const SHOWN_KINDS: ReadonlySet<AttachmentRef["kind"]> = new Set(["image", "audio"]);

/**
 * The files a tool call made for the user to see or play, in order: its pictures and speech clips. Empty when the
 * row has no record or the call made none. These files never reach the model.
 */
export function displayMediaOf(record: ToolRecord | undefined): AttachmentRef[] {
  return (record?.displayAttachments ?? []).filter((file) => SHOWN_KINDS.has(file.kind));
}
