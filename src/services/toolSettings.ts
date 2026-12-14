import {
  defaultChatState,
  dispatchToolStateKey,
  parseAllowedFolders,
  parseToolState,
  serializeAllowedFolders,
  TOOL_ALLOWED_FOLDERS_KEY,
  type ToolState,
  toolStateKey,
} from "../utils/toolAccess";
import {
  parseGroupMemory,
  serializeGroupMemory,
  type ToolStates,
  toolGroupMemoryKey,
} from "../utils/toolGroupSwitch";
import type { ToolScope } from "../utils/toolScope";
import { parseRenderPages, WEB_FETCH_RENDER_KEY } from "../utils/webFetchRender";
import {
  parseSourceIds,
  serializeSourceIds,
  WEB_SEARCH_SOURCES_KEY,
} from "../utils/webSearchSources";
import * as db from "./database";

/**
 * The saved state of each named tool. A tool with nothing saved takes its chat default (see `defaultChatState`);
 * an invalid saved value is off. A read that fails rejects, so the caller does not treat a broken read as "all off".
 */
export async function loadToolStates(names: string[]): Promise<Record<string, ToolState>> {
  const entries = await Promise.all(
    names.map(async (name) => {
      const raw = await db.getPreference<string>(toolStateKey(name));
      const state = raw === null ? defaultChatState(name) : parseToolState(raw);
      return [name, state] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/** Saves one tool's state. */
export async function saveToolState(name: string, state: ToolState): Promise<void> {
  await db.setPreference(toolStateKey(name), state, "string");
}

/**
 * The Dispatch states the user has set, by tool name. A tool with nothing saved is left out: it is On in Dispatch.
 * A read that fails rejects, like the chat states.
 */
export async function loadDispatchToolStates(names: string[]): Promise<Record<string, ToolState>> {
  const entries = await Promise.all(
    names.map(async (name) => {
      const raw = await db.getPreference<string>(dispatchToolStateKey(name));
      return [name, raw === null ? null : parseToolState(raw)] as const;
    }),
  );
  return Object.fromEntries(
    entries.filter((entry): entry is [string, ToolState] => entry[1] !== null),
  );
}

/** Saves one tool's Dispatch state. */
export async function saveDispatchToolState(name: string, state: ToolState): Promise<void> {
  await db.setPreference(dispatchToolStateKey(name), state, "string");
}

/** The saved list of folders the file tools may read. Empty when nothing is saved. */
export async function loadAllowedFolders(): Promise<string[]> {
  const raw = await db.getPreference<string>(TOOL_ALLOWED_FOLDERS_KEY);
  return parseAllowedFolders(raw);
}

/** Saves the whole folder list. The list is stored as JSON text inside the preference. */
export async function saveAllowedFolders(folders: string[]): Promise<void> {
  await db.setPreference(TOOL_ALLOWED_FOLDERS_KEY, serializeAllowedFolders(folders), "string");
}

/** The saved list of enabled web search source ids. Empty when nothing is saved. */
export async function loadSearchSourceIds(): Promise<string[]> {
  const raw = await db.getPreference<string>(WEB_SEARCH_SOURCES_KEY);
  return parseSourceIds(raw);
}

/** Saves the whole list of enabled search source ids, as JSON text inside the preference. */
export async function saveSearchSourceIds(ids: string[]): Promise<void> {
  await db.setPreference(WEB_SEARCH_SOURCES_KEY, serializeSourceIds(ids), "string");
}

/** The saved "Read pages that need JavaScript" setting. On when nothing valid is saved. */
export async function loadRenderPages(): Promise<boolean> {
  const raw = await db.getPreference<unknown>(WEB_FETCH_RENDER_KEY);
  return parseRenderPages(raw);
}

/** Saves the "Read pages that need JavaScript" setting as a boolean. */
export async function saveRenderPages(on: boolean): Promise<void> {
  await db.setPreference(WEB_FETCH_RENDER_KEY, on, "boolean");
}

/**
 * The states a tool group had before its switch turned it off, in one scope. Empty when nothing is remembered. A
 * failed read rejects, so a broken read is not taken for "nothing remembered".
 */
export async function loadGroupMemory(scope: ToolScope, groupKey: string): Promise<ToolStates> {
  const raw = await db.getPreference<string>(toolGroupMemoryKey(scope, groupKey));
  return parseGroupMemory(raw);
}

/** Saves the states a tool group remembers in one scope. An empty map forgets them. */
export async function saveGroupMemory(
  scope: ToolScope,
  groupKey: string,
  memory: ToolStates,
): Promise<void> {
  await db.setPreference(
    toolGroupMemoryKey(scope, groupKey),
    serializeGroupMemory(memory),
    "string",
  );
}
