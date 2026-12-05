import type { AttachmentFile } from "../types";

/**
 * A data URL for an attachment that already holds its bytes (an image or audio clip), or null when the file has no
 * data or no MIME type. The webview shows or plays this URL, so the file is not read from disk a second time.
 */
export function attachmentDataUrl(file: AttachmentFile): string | null {
  if (!file.data || !file.mime) return null;
  return `data:${file.mime};base64,${file.data}`;
}
