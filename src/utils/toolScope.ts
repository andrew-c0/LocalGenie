import { chatStateOf } from "./chatTools";
import { dispatchStateOf } from "./dispatchTools";
import type { ToolState } from "./toolAccess";

/**
 * Pure rules for the two scopes of Settings > Tools: chat conversations and Dispatch conversations. Each tool has
 * a state in each scope. No state and no I/O here.
 */

/** The conversations a tool's state applies to. */
export type ToolScope = "chat" | "dispatch";

/** The scope's name as the switch and the row labels show it. */
export const TOOL_SCOPE_LABEL: Record<ToolScope, string> = {
  chat: "Chat",
  dispatch: "Dispatch",
};

/** How a count of tools that are on reads in that scope, for example "1 on in chats". */
export const TOOL_SCOPE_ON_PHRASE: Record<ToolScope, string> = {
  chat: "on in chats",
  dispatch: "on in Dispatch",
};

/** A tool's state in one scope. Chat uses the chat rules, which keep a Dispatch-only tool off. */
export function scopeStateOf(
  scope: ToolScope,
  name: string,
  states: Record<string, ToolState>,
  dispatchStates: Record<string, ToolState>,
): ToolState {
  return scope === "chat" ? chatStateOf(name, states) : dispatchStateOf(name, dispatchStates);
}
