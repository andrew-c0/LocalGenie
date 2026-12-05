import { parseJsonObject } from "./toolRecords";

/** The first lines of the content an approval shows. The rest is counted, not shown. */
export const WRITE_PREVIEW_LINES = 12;

/** What an approval shows of a `write_text_file` call: its path, its size and the first lines of its content. */
export interface WritePreview {
  path: string;
  characters: number;
  lines: number;
  previewLines: string[];
  /** Lines of the content the preview does not show. */
  hiddenLines: number;
}

/**
 * The preview of a `write_text_file` call's arguments. Null when the arguments are not a path and a content text,
 * in which case the dialog shows the raw arguments instead.
 */
export function writePreview(args: string, maxLines = WRITE_PREVIEW_LINES): WritePreview | null {
  const parsed = parseJsonObject(args);
  if (typeof parsed?.path !== "string" || typeof parsed.content !== "string") return null;
  const allLines = parsed.content.split(/\r?\n/);
  return {
    path: parsed.path,
    characters: Array.from(parsed.content).length,
    lines: allLines.length,
    previewLines: allLines.slice(0, maxLines),
    hiddenLines: Math.max(0, allLines.length - maxLines),
  };
}

/** The size line of the preview, for example "Writes 1,204 characters in 40 lines." */
export function writeSizeText(preview: Pick<WritePreview, "characters" | "lines">): string {
  const characters = preview.characters.toLocaleString("en-US");
  const lines = preview.lines === 1 ? "1 line" : `${preview.lines.toLocaleString("en-US")} lines`;
  return `Writes ${characters} characters in ${lines}.`;
}

/** The text the approval's preview block shows: the first lines, then a count of the lines left out. */
export function writePreviewText(
  preview: Pick<WritePreview, "previewLines" | "hiddenLines">,
): string {
  const shown = preview.previewLines.join("\n");
  if (preview.hiddenLines === 0) return shown;
  return `${shown}\n… ${preview.hiddenLines} more lines`;
}
