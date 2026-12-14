import type { ToolSpec } from "../types";
import { groupToolsBySource, parseMcpToolName, UNNAMED_SERVER } from "./mcpTools";
import type { PickItem, PickMark } from "./pickList";
import { readsPrivateData } from "./toolAccess";
import { groupToolsByCategory, toolCategoryOf } from "./toolCategories";
import { toolLabel } from "./toolLines";
import type { ToolEntry } from "./toolsChip";

/** The approval and risk glyphs of a tool row, from its state and its risk. Each glyph says what it means. */
export function toolMarksOf(entry: ToolEntry): PickMark[] {
  const { tool } = entry;
  const marks: PickMark[] = [];
  if (entry.state === "ask") marks.push({ kind: "approval", text: "Asks before each use" });
  if (tool.risk === "write") {
    marks.push({ kind: "write", text: "Changes files in the folders you allowed" });
  }
  if (tool.risk === "network") marks.push({ kind: "network", text: "Reaches the internet" });
  if (tool.risk === "external") {
    marks.push({ kind: "external", text: "Runs on an external MCP server" });
  }
  if (readsPrivateData(tool)) {
    marks.push({ kind: "private", text: "Reads your files or past conversations" });
  }
  return marks;
}

/** The row's name: the label of a built-in tool, or the tool's own name for an MCP tool (its server is the group). */
function toolName(tool: ToolSpec): string {
  if (tool.source !== "mcp") return toolLabel(tool.name);
  return parseMcpToolName(tool.name)?.toolName ?? tool.name;
}

/** The group a tool sits under: its kind for a built-in tool, its server for an MCP tool. */
function groupOf(tool: ToolSpec): string {
  return tool.source === "mcp"
    ? tool.serverName || UNNAMED_SERVER
    : toolCategoryOf(tool.name).title;
}

/** The first line of a tool's description, or null when it has none. The row cuts it to one line. */
function firstLine(text: string): string | null {
  const line = text.split("\n")[0]?.trim() ?? "";
  return line === "" ? null : line;
}

/**
 * The tools chip's rows: the built-in tools by kind (Files, Web, Media, ...), then one group per MCP server. A tool that
 * cannot be used now carries its reason in place of its description. The order of the entries does not matter.
 */
export function toolPickItems(entries: readonly ToolEntry[]): PickItem[] {
  const byName = new Map(entries.map((entry) => [entry.tool.name, entry]));
  const groups = groupToolsBySource(entries.map((entry) => entry.tool));
  const ordered = [
    ...groupToolsByCategory(groups.native).flatMap((group) => group.tools),
    ...groups.servers.flatMap((server) => server.tools),
  ];
  return ordered.flatMap((tool) => {
    const entry = byName.get(tool.name);
    if (!entry) return [];
    return [
      {
        id: tool.name,
        name: toolName(tool),
        description: firstLine(tool.description),
        group: groupOf(tool),
        checked: entry.checked,
        available: entry.available,
        reason: entry.available ? null : (entry.reason ?? entry.stateText),
        marks: toolMarksOf(entry),
      },
    ];
  });
}
