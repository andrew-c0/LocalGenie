import { mcpDisplayName } from "./mcpTools";

/**
 * Pure names for a tool's card in Settings > Tools: the name of a built-in tool as a noun or command, not
 * the past-tense line of a tool call (that is `toolLabel` in toolLines). An MCP tool keeps its own name.
 */

/** The settings name of each built-in tool. A tool not listed here shows its raw name. */
const SETTINGS_NAMES = new Map<string, string>([
  ["list_directory", "List folder"],
  ["read_text_file", "Read text file"],
  ["read_image", "Look at images"],
  ["write_text_file", "Write file"],
  ["web_search", "Web search"],
  ["web_fetch", "Fetch web page"],
  ["system_info", "System info"],
  ["ask_user", "Ask the user"],
  ["generate_image", "Generate image"],
  ["edit_image", "Edit image"],
  ["upscale_image", "Upscale image"],
  ["speak_text", "Speak text"],
  ["transcribe_audio", "Transcribe audio"],
  ["read_text_from_image", "Read text from image"],
  ["search_history", "Search past conversations"],
]);

/**
 * The name a tool's settings card shows. A built-in tool reads its settings name; an MCP tool reads
 * "<server> · <tool>" as before; any other name shows as it is.
 */
export function toolSettingsName(name: string, serverName?: string): string {
  return SETTINGS_NAMES.get(name) ?? mcpDisplayName(name, serverName) ?? name;
}
