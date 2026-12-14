import type { SearchSourceInfo, ToolSpec } from "../types";
import { CHAT_OFF_REASON, chatToolStateText } from "./chatTools";
import { dispatchToolNote } from "./dispatchTools";
import type { ToolState } from "./toolAccess";
import { isOfferable } from "./webSearchSources";

/** One tool as the tools popover shows it: its state, whether it is used here, and why it cannot be. */
export interface ToolEntry {
  tool: ToolSpec;
  /** The tool's state for this kind of conversation. "ask" puts the approval glyph on its row. */
  state: ToolState;
  /** The state as small text: "On", "Asks first", "Off" or "No search source on". */
  stateText: string;
  /** The tool can be used here now. Its switch is enabled then. */
  available: boolean;
  /** The switch is on: the tool is used here. */
  checked: boolean;
  /** Why the tool cannot be used here, shown under its switch. Null when it can, or needs no reason. */
  reason: string | null;
}

export interface ToolEntrySettings {
  /**
   * A Dispatch conversation, whose `states` must then be the Dispatch states; a chat uses the chat states. Either way
   * an Off tool is listed but cannot be used. This picks the reason its row gives.
   */
  isDispatch: boolean;
  /** The state of each tool for this kind of conversation: the chat states, or the Dispatch states in Dispatch. */
  states: Record<string, ToolState>;
  enabledSearchSources: string[];
  searchSources: SearchSourceInfo[];
  /** The tools switched off here (for the chat or the conversation). */
  disabled: readonly string[];
}

/** The popover's entries for the listed tools, in the order given. */
export function toolEntriesOf(tools: ToolSpec[], settings: ToolEntrySettings): ToolEntry[] {
  return tools.map((tool) => entryOf(tool, settings));
}

function chatReasonOf(state: ToolState): string | null {
  return state === "off" ? CHAT_OFF_REASON : null;
}

function entryOf(tool: ToolSpec, settings: ToolEntrySettings): ToolEntry {
  const state = settings.states[tool.name] ?? "off";
  const offerable = isOfferable(tool, settings.enabledSearchSources, settings.searchSources);
  const available = offerable && state !== "off";
  return {
    tool,
    state,
    stateText: chatToolStateText(state, offerable),
    available,
    checked: available && !settings.disabled.includes(tool.name),
    reason: settings.isDispatch ? dispatchToolNote(state) : chatReasonOf(state),
  };
}
