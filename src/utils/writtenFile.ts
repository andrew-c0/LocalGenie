import type { Message } from "../types";
import { parseJsonObject } from "./toolRecords";

/** The tool whose successful result names a file it wrote. */
const WRITE_TOOL = "write_text_file";

/** The result text of a successful write starts with "Created " or "Replaced " and then the path. */
const WRITE_RESULT_START = /^(Created|Replaced) /;

/**
 * The path a successful `write_text_file` call wrote, read from its arguments, or null. Null for any other tool,
 * for a call that failed, was denied or was stopped, and for a result that does not report a write.
 */
export function writtenFilePath(row: Pick<Message, "content" | "toolRecord">): string | null {
  const record = row.toolRecord;
  if (!record || record.name !== WRITE_TOOL || record.status !== "ok") return null;
  if (!WRITE_RESULT_START.test(row.content)) return null;
  const path = parseJsonObject(record.arguments)?.path;
  return typeof path === "string" && path.trim() !== "" ? path : null;
}
