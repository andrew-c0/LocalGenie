import {
  loadGroupMemory,
  saveAllowedFolders,
  saveDispatchToolState,
  saveGroupMemory,
  saveSearchSourceIds,
  saveToolState,
} from "../services/toolSettings";
import type { ToolSpec } from "../types";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";
import { toolCardLock } from "../utils/toolCardLock";
import {
  groupOffChanges,
  groupOnChanges,
  groupStatesOf,
  type ToolStates,
} from "../utils/toolGroupSwitch";
import type { ToolScope } from "../utils/toolScope";
import { toggleSource } from "../utils/webSearchSources";
import type { ToolStoreState } from "./toolStoreTypes";

// The writes behind the tool store: each save of tool settings, folders, search sources and group switches. Each one shows its result.

export type StoreSetter = (partial: Partial<ToolStoreState>) => void;

/**
 * Turns a group on or off in one scope. Off saves each tool's state, then sets them all off. On restores the saved
 * states (or the defaults) and then forgets them, once they are written. Refuses until the settings have loaded, so
 * a save never works from empty states. Never rejects.
 */
export async function writeGroupOn(
  scope: ToolScope,
  groupKey: string,
  tools: readonly ToolSpec[],
  on: boolean,
  get: () => ToolStoreState,
  set: StoreSetter,
): Promise<void> {
  const { loaded, enabledSearchSources, searchSources } = get();
  if (!loaded) {
    toast.error("Could not change the tools", "The tool settings have not loaded yet.");
    return;
  }
  const isLocked = (tool: ToolSpec) =>
    toolCardLock(tool, enabledSearchSources, searchSources).locked;
  try {
    if (on) {
      const remembered = await loadGroupMemory(scope, groupKey);
      const { states, dispatchStates } = get();
      const changes = groupOnChanges(tools, scope, remembered, isLocked, states, dispatchStates);
      await writeScopeStates(scope, changes, get, set);
      await saveGroupMemory(scope, groupKey, {});
      return;
    }
    const { states, dispatchStates } = get();
    const changes = groupOffChanges(tools, scope, states, dispatchStates);
    if (Object.keys(changes).length === 0) return;
    await saveGroupMemory(scope, groupKey, groupStatesOf(tools, scope, states, dispatchStates));
    await writeScopeStates(scope, changes, get, set);
  } catch (err) {
    toast.error("Could not change the tools", errorMessage(err));
  }
}

/** Saves each tool's state in one scope, one after another, and shows each one as it is saved. */
export async function writeScopeStates(
  scope: ToolScope,
  changes: ToolStates,
  get: () => ToolStoreState,
  set: StoreSetter,
): Promise<void> {
  for (const [name, state] of Object.entries(changes)) {
    if (scope === "chat") {
      await saveToolState(name, state);
      set({ states: { ...get().states, [name]: state } });
    } else {
      await saveDispatchToolState(name, state);
      set({ dispatchStates: { ...get().dispatchStates, [name]: state } });
    }
  }
}

/** Saves the folder list and shows it. A failed save keeps the old list. Resolves to whether it saved. */
export async function saveFolders(next: string[], set: StoreSetter): Promise<boolean> {
  try {
    await saveAllowedFolders(next);
  } catch (err) {
    toast.error("Could not save the allowed folders", errorMessage(err));
    return false;
  }
  set({ allowedFolders: next });
  return true;
}

/**
 * Turns one search source on or off: saves the new list, then shows it. Refuses until the settings have
 * loaded, so a save never overwrites the saved list with an empty one. Never rejects.
 */
export async function writeSourceEnabled(
  id: string,
  on: boolean,
  get: () => ToolStoreState,
  set: StoreSetter,
): Promise<void> {
  const { enabledSearchSources, loaded } = get();
  if (!loaded) {
    toast.error("Could not change the search source", "The tool settings have not loaded yet.");
    return;
  }
  const next = toggleSource(enabledSearchSources, id, on);
  if (next === enabledSearchSources) return;
  try {
    await saveSearchSourceIds(next);
  } catch (err) {
    toast.error("Could not save the search sources", errorMessage(err));
    return;
  }
  set({ enabledSearchSources: next });
}
