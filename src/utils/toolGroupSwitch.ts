import type { ToolSpec } from "../types";
import { ASK_USER } from "./askUser";
import { dispatchDefaultState } from "./dispatchTools";
import { isDispatchOnlyTool } from "./searchHistory";
import { parseToolState, type ToolState } from "./toolAccess";
import { scopeStateOf, type ToolScope } from "./toolScope";

/**
 * Pure rules for the switch on a Settings > Tools accordion, which turns every tool of its group on or off in one
 * scope. Turning it off remembers each tool's state so turning it on can restore them. No state and no I/O here.
 */

/** Tool states by tool name. A tool missing from the map has no state recorded. */
export type ToolStates = Record<string, ToolState>;

/** The storage key of a built-in category's group. */
export function categoryGroupKey(categoryId: string): string {
  return `category:${categoryId}`;
}

/** The storage key of one MCP server's group. */
export function serverGroupKey(serverId: string): string {
  return `server:${serverId}`;
}

/** The preference key of a group's remembered states in one scope. */
export function toolGroupMemoryKey(scope: ToolScope, groupKey: string): string {
  return `tool_group_memory_${scope}_${groupKey}`;
}

/**
 * Whether a group switch can turn a tool on in this scope. A locked tool cannot be offered now, and a Dispatch-only
 * tool is never offered in chats.
 */
export function canTurnOnInScope(
  tool: ToolSpec,
  scope: ToolScope,
  isLocked: (tool: ToolSpec) => boolean,
): boolean {
  if (scope === "chat" && isDispatchOnlyTool(tool.name)) return false;
  return !isLocked(tool);
}

/** True when at least one tool of the group is not off in the scope. That is the switch's checked state. */
export function groupIsOn(
  tools: readonly ToolSpec[],
  scope: ToolScope,
  states: ToolStates,
  dispatchStates: ToolStates,
): boolean {
  return tools.some((tool) => scopeStateOf(scope, tool.name, states, dispatchStates) !== "off");
}

/** True when turning the group on would change at least one tool. */
export function groupCanTurnOn(
  tools: readonly ToolSpec[],
  scope: ToolScope,
  isLocked: (tool: ToolSpec) => boolean,
): boolean {
  return tools.some((tool) => canTurnOnInScope(tool, scope, isLocked));
}

/** Each tool's state in the scope, as turning the group off remembers it. */
export function groupStatesOf(
  tools: readonly ToolSpec[],
  scope: ToolScope,
  states: ToolStates,
  dispatchStates: ToolStates,
): ToolStates {
  return Object.fromEntries(
    tools.map((tool) => [tool.name, scopeStateOf(scope, tool.name, states, dispatchStates)]),
  );
}

/** The writes that turn the group off: every tool that is not already off is set to off. */
export function groupOffChanges(
  tools: readonly ToolSpec[],
  scope: ToolScope,
  states: ToolStates,
  dispatchStates: ToolStates,
): ToolStates {
  const changes: ToolStates = {};
  for (const tool of tools) {
    if (scopeStateOf(scope, tool.name, states, dispatchStates) !== "off") {
      changes[tool.name] = "off";
    }
  }
  return changes;
}

/**
 * The state a tool takes when its group turns on and nothing non-off was remembered for it. In chats that is Ask,
 * or On for Ask the user. In Dispatch it is the tool's Dispatch default, unless that is Off, which becomes Ask: a
 * tool that changes files or runs a long job is never turned straight to On.
 */
export function defaultOnState(name: string, scope: ToolScope): ToolState {
  if (scope === "chat") return name === ASK_USER ? "on" : "ask";
  const dispatchDefault = dispatchDefaultState(name);
  return dispatchDefault === "off" ? "ask" : dispatchDefault;
}

/** The state a tool takes when its group turns on: the remembered state if it was not off, else the default. */
export function restoredState(name: string, scope: ToolScope, remembered: ToolStates): ToolState {
  const previous: ToolState | undefined = remembered[name];
  return previous && previous !== "off" ? previous : defaultOnState(name, scope);
}

/**
 * The writes that turn the group on: each tool that can be turned on gets its restored state, where that differs
 * from what it has now. Locked tools and Dispatch-only tools in chats are left as they are.
 */
export function groupOnChanges(
  tools: readonly ToolSpec[],
  scope: ToolScope,
  remembered: ToolStates,
  isLocked: (tool: ToolSpec) => boolean,
  states: ToolStates,
  dispatchStates: ToolStates,
): ToolStates {
  const changes: ToolStates = {};
  for (const tool of tools) {
    if (!canTurnOnInScope(tool, scope, isLocked)) continue;
    const target = restoredState(tool.name, scope, remembered);
    if (scopeStateOf(scope, tool.name, states, dispatchStates) !== target) {
      changes[tool.name] = target;
    }
  }
  return changes;
}

function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * The remembered states, from the stored JSON text (or the parsed object). Anything unreadable reads as nothing
 * remembered; a state that is not a valid one reads as off.
 */
export function parseGroupMemory(raw: unknown): ToolStates {
  const value = typeof raw === "string" ? parseJsonText(raw) : raw;
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([name, state]) => [name, parseToolState(state)]),
  );
}

/** The remembered states as the JSON text stored in the preference table. */
export function serializeGroupMemory(memory: ToolStates): string {
  return JSON.stringify(memory);
}
