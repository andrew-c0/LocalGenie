/**
 * Pure rules for the per-chat tools chip: which tools the chip lists and how many are active in a chat.
 * No state and no I/O here; the composer's chip reads them from the tool store.
 */

import type { ToolSpec } from "../types";
import { isDispatchOnlyTool } from "./searchHistory";
import type { ToolState } from "./toolAccess";

/** The global state as the chip's popover shows it. */
const CHAT_TOOL_STATE_TEXT: Record<ToolState, string> = {
  off: "Off",
  ask: "Asks first",
  on: "On",
};

/** The popover text for a tool the model cannot be offered now, because no search source is on. */
const NO_SOURCE_STATE_TEXT = "No search source on";

/**
 * The state of a tool as the popover shows it, as small text. A tool that cannot be offered now (see
 * `isOfferable`) reads "No search source on" whatever its global state is.
 */
export function chatToolStateText(state: ToolState, offerable: boolean): string {
  return offerable ? CHAT_TOOL_STATE_TEXT[state] : NO_SOURCE_STATE_TEXT;
}

/**
 * The chat state of a tool: its saved state, except that a Dispatch-only tool is always off in a chat. The chat's run
 * and its Settings card both read this, so a chat never offers such a tool.
 */
export function chatStateOf(name: string, states: Record<string, ToolState>): ToolState {
  if (isDispatchOnlyTool(name)) return "off";
  return states[name] ?? "off";
}

/** Why a chat cannot use a tool that is off in Settings, shown under its row. */
export const CHAT_OFF_REASON = "Off for chat in Settings";

/**
 * The tools the chip lists, in registry order: every tool a chat can have. One that is off is listed as unavailable,
 * so the chip is there from the start. A Dispatch-only tool is never listed.
 */
export function chatToolRows(tools: ToolSpec[]): ToolSpec[] {
  return tools.filter((tool) => !isDispatchOnlyTool(tool.name));
}

/** The chip's accessible name, for example "Tools for this chat, 3 active". */
export function chatToolsLabel(activeCount: number): string {
  return `Tools for this chat, ${activeCount} active`;
}
