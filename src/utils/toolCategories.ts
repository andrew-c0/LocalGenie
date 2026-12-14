import type { ToolSpec } from "../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "./appTools";
import { ASK_USER } from "./askUser";
import { countLabel } from "./format";
import { SEARCH_HISTORY_TOOL } from "./searchHistory";
import { TOOL_SCOPE_ON_PHRASE, type ToolScope } from "./toolScope";

/**
 * Pure rules for grouping the built-in tools in Settings > Tools: which category each tool sits in, and
 * the order of the groups. No state and no I/O here.
 */

/** A heading in Settings > Tools and the built-in tools under it. */
export interface ToolCategory {
  id: string;
  title: string;
  toolNames: readonly string[];
}

/** The built-in tools by category, in the order the categories show. */
export const TOOL_CATEGORIES: readonly ToolCategory[] = [
  {
    id: "files",
    title: "Files",
    toolNames: ["list_directory", "read_text_file", "read_image", "write_text_file"],
  },
  { id: "web", title: "Web", toolNames: ["web_fetch", "web_search"] },
  {
    id: "media",
    title: "Media",
    toolNames: [
      GENERATE_IMAGE_TOOL,
      EDIT_IMAGE_TOOL,
      UPSCALE_IMAGE_TOOL,
      SPEAK_TEXT_TOOL,
      TRANSCRIBE_AUDIO_TOOL,
      READ_TEXT_IMAGE_TOOL,
    ],
  },
  {
    id: "system",
    title: "System and conversation",
    toolNames: ["system_info", ASK_USER, SEARCH_HISTORY_TOOL],
  },
];

/** The category of a built-in tool that no category lists. It shows last. */
const OTHER_CATEGORY: ToolCategory = { id: "other", title: "Other", toolNames: [] };

const CATEGORY_BY_TOOL = new Map<string, ToolCategory>(
  TOOL_CATEGORIES.flatMap((category) =>
    category.toolNames.map((name): [string, ToolCategory] => [name, category]),
  ),
);

/** The category a tool name belongs to. A name no category lists is in "Other". */
export function toolCategoryOf(name: string): ToolCategory {
  return CATEGORY_BY_TOOL.get(name) ?? OTHER_CATEGORY;
}

/** One category's tools, from the tool list. */
export interface ToolCategoryGroup {
  id: string;
  title: string;
  tools: ToolSpec[];
}

/**
 * Splits the built-in tools into their categories, in category order. A category with no tools is left out.
 * Each group keeps the registry order of its tools; an unknown tool goes to "Other".
 */
export function groupToolsByCategory(tools: ToolSpec[]): ToolCategoryGroup[] {
  const byCategory = new Map<string, ToolSpec[]>();
  for (const tool of tools) {
    const { id } = toolCategoryOf(tool.name);
    const bucket = byCategory.get(id);
    if (bucket) {
      bucket.push(tool);
    } else {
      byCategory.set(id, [tool]);
    }
  }

  return [...TOOL_CATEGORIES, OTHER_CATEGORY].flatMap((category) => {
    const categoryTools = byCategory.get(category.id);
    return categoryTools ? [{ id: category.id, title: category.title, tools: categoryTools }] : [];
  });
}

/** The line a category's expander shows: its tool count and how many of its tools are on in the scope. */
export function toolCategorySummary(toolCount: number, onCount: number, scope: ToolScope): string {
  return `${countLabel(toolCount, "tool", "tools")} · ${onCount} ${TOOL_SCOPE_ON_PHRASE[scope]}`;
}
