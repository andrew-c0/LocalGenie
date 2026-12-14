import type { McpDraft } from "./mcpServers";

/**
 * Whether a form's fields differ from the record being edited (or from empty, for a new one). A drawer that closes
 * with changes asks first, so these decide when it asks. Whitespace at the ends does not count: the save trims it.
 */

/** A memory entry's text against the saved text ("" for a new entry). */
export function memoryDraftChanged(savedContent: string, content: string): boolean {
  return content.trim() !== savedContent.trim();
}

/** A skill's three fields against the saved skill (empty for a new one). */
export function skillDraftChanged(
  saved: { name: string; description: string; body: string },
  draft: { name: string; description: string; body: string },
): boolean {
  return (
    draft.name.trim() !== saved.name.trim() ||
    draft.description.trim() !== saved.description.trim() ||
    draft.body.trim() !== saved.body.trim()
  );
}

/**
 * An MCP server draft against the one it started from. The row ids are random per draft, so the rows are compared by
 * their key and value only.
 */
export function mcpDraftChanged(initial: McpDraft, draft: McpDraft): boolean {
  const rowsOf = (rows: McpDraft["env"]) => rows.map((row) => [row.key, row.value]);
  return (
    JSON.stringify({ ...draft, env: rowsOf(draft.env), headers: rowsOf(draft.headers) }) !==
    JSON.stringify({ ...initial, env: rowsOf(initial.env), headers: rowsOf(initial.headers) })
  );
}
