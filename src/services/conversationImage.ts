import type { Message, ToolResult } from "../types";
import { errorMessage } from "../utils/errorMessage";
import { formatBytes } from "../utils/format";
import { conversationFilePath } from "../utils/toolInputFile";
import { READ_IMAGE_TOOL } from "../utils/toolLoop";
import { parseJsonObject } from "../utils/toolRecords";
import { readAttachment } from "./attachments";

/** The text the model reads when a picture of the conversation cannot be read again. */
const UNREADABLE_PICTURE_TEXT = "This picture could not be read.";

/** The `path` argument of a call's JSON arguments, trimmed. Null when it is missing or blank. */
function pathArgument(rawArguments: string): string | null {
  const path = parseJsonObject(rawArguments)?.path;
  if (typeof path !== "string") return null;
  const trimmed = path.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * The result of a `read_image` call for a picture the conversation holds (an attachment, or a picture a tool row
 * shows). The picture is read from its stored path, so the allowed folders do not apply to it. The result has the
 * shape the backend gives for a picture it reads, so the vision gate and the chat treat both the same.
 *
 * Resolves with null when the call is not `read_image`, its arguments carry no path, or the path names no picture of
 * the conversation; the call then goes to the backend as before. A picture that cannot be read again is a failed
 * result, not null. Never rejects.
 */
export async function conversationImageResult(
  name: string,
  rawArguments: string,
  messages: readonly Message[],
): Promise<ToolResult | null> {
  if (name !== READ_IMAGE_TOOL) return null;
  const path = pathArgument(rawArguments);
  if (path === null) return null;
  const storedPath = conversationFilePath(path, messages, "image");
  if (storedPath === null) return null;

  const started = Date.now();
  try {
    const file = await readAttachment(storedPath);
    const durationMs = Date.now() - started;
    if (file.mime === null) {
      return { ok: false, content: UNREADABLE_PICTURE_TEXT, truncated: false, durationMs };
    }
    return {
      ok: true,
      content: `Image ${file.name}, ${file.mime}, ${formatBytes(file.size)}. It is attached below.`,
      truncated: false,
      durationMs,
      attachment: { path: storedPath, name: file.name, mime: file.mime },
    };
  } catch (err) {
    return {
      ok: false,
      content: errorMessage(err),
      truncated: false,
      durationMs: Date.now() - started,
    };
  }
}
