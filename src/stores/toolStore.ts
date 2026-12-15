import { create } from "zustand";
import { addToolGrant, listToolGrants, removeToolGrant } from "../services/toolGrants";
import {
  loadAllowedFolders,
  loadDispatchToolStates,
  loadGroupMemory,
  loadRenderPages,
  loadSearchSourceIds,
  loadToolStates,
  saveAllowedFolders,
  saveDispatchToolState,
  saveGroupMemory,
  saveRenderPages,
  saveSearchSourceIds,
  saveToolState,
} from "../services/toolSettings";
import { listSearchSources, listTools } from "../services/tools";
import type { SearchSourceInfo, ToolGrant, ToolSpec } from "../types";
import { withAppTools } from "../utils/appTools";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";
import { addAllowedFolder, removeAllowedFolder, type ToolState } from "../utils/toolAccess";
import { toolCardLock } from "../utils/toolCardLock";
import {
  addGrantTo,
  type GrantsBySession,
  grantCovers,
  grantTargetOf,
  removeGrantFrom,
  sameGrant,
  withLoadedGrants,
} from "../utils/toolGrants";
import {
  groupOffChanges,
  groupOnChanges,
  groupStatesOf,
  type ToolStates,
} from "../utils/toolGroupSwitch";
import { toolLabel } from "../utils/toolLines";
import type { ToolScope } from "../utils/toolScope";
import { toggleSource } from "../utils/webSearchSources";

interface ToolStoreState {
  /** The saved state of each tool, by name, for chats. A tool missing from the map is off. */
  states: Record<string, ToolState>;
  /**
   * The Dispatch state the user set for each tool, by name. A tool missing from the map has none of its own
   * and is On in Dispatch (see `dispatchStateOf`). The chat state does not reach Dispatch.
   */
  dispatchStates: Record<string, ToolState>;
  /** The absolute folders the file tools may read. Empty until loaded. */
  allowedFolders: string[];
  /** The tools the backend knows, from `tool_list`, with the app's own tools added. Empty until loaded. */
  tools: ToolSpec[];
  /** The web search sources the backend offers, from `web_search_sources`. Empty until loaded. */
  searchSources: SearchSourceInfo[];
  /** The ids of the search sources the user turned on. An id the source list no longer has is ignored when used. */
  enabledSearchSources: string[];
  /** Whether `web_fetch` may render a page that needs JavaScript in a hidden window. On unless the user turned it off. */
  renderPages: boolean;
  /** True once the tool list, the states, the folders and the search sources have all been read. Writes wait for it. */
  loaded: boolean;
  /** The first-load failure, kept as the raw error. Null when the last load worked or has not failed. */
  loadError: unknown;
  /**
   * The grants of each conversation ("Allow for this chat" or "this conversation"), by session id. Saved in the
   * database; `loadGrants` reads them at startup.
   */
  chatGrants: GrantsBySession;
  /**
   * Tools switched off for one chat, by session id. A chat's tools are on unless listed here. In memory
   * only: a restart turns them back on.
   */
  chatDisabled: Record<string, string[]>;
  /** Reads the tool list, the saved states, the folders and the search sources. Safe to call again to retry. */
  load: () => Promise<void>;
  /**
   * Reads the saved grants of every conversation, once at startup. A failure is logged and leaves no grants loaded;
   * it does not block startup. Never rejects.
   */
  loadGrants: () => Promise<void>;
  /**
   * Resolves at once when the settings are loaded. Otherwise loads them, sharing one load in flight, and resolves
   * when it ends. Never rejects: a failed load leaves `loadError` set and `loaded` false.
   */
  ensureLoaded: () => Promise<void>;
  /**
   * Re-reads only the tool list, for when an MCP server starts or stops. States already known are kept;
   * a new tool gets its saved state. A failure is logged and the old list stays.
   */
  refreshTools: () => Promise<void>;
  /** Saves one tool's chat state, then shows it. A failed save keeps the old state and shows a toast. */
  setState: (name: string, state: ToolState) => Promise<void>;
  /** Saves one tool's Dispatch state, then shows it. From then on the tool's Dispatch state is its own. */
  setDispatchState: (name: string, state: ToolState) => Promise<void>;
  /**
   * Turns every tool of one accordion's group on or off in one scope (see `utils/toolGroupSwitch`). Off remembers
   * each state first; On restores them. Writes queue, so a quick off and on run in order. Never rejects.
   */
  setGroupOn: (
    scope: ToolScope,
    groupKey: string,
    tools: readonly ToolSpec[],
    on: boolean,
  ) => Promise<void>;
  /** Adds a folder and saves the list. Resolves to true when the folder was added. */
  addFolder: (path: string) => Promise<boolean>;
  /** Removes a folder and saves the list. */
  removeFolder: (path: string) => Promise<void>;
  /** Turns one search source on or off and saves the list. Writes queue, so quick toggles all stick. */
  setSourceEnabled: (id: string, on: boolean) => Promise<void>;
  /** Saves the "Read pages that need JavaScript" setting, then shows it. A failed save keeps the old value and shows a toast. */
  setRenderPages: (on: boolean) => Promise<void>;
  /**
   * Records that the conversation may run this tool for this target without asking again. The grant applies at once;
   * the save follows. A failed save is logged and shown as a toast, and the grant still applies for this session.
   */
  grantForChat: (sessionId: string, toolName: string, target: string) => Promise<void>;
  /** True when a grant of the conversation covers this call (its tool, and its host or folder). */
  hasGrantFor: (sessionId: string, toolName: string, argumentsJson: string) => boolean;
  /** The grants of one conversation. Empty when it has none. */
  grantsOf: (sessionId: string) => ToolGrant[];
  /**
   * Removes a grant at once. The removal stays for this session even if the save fails (a failed save is shown as a
   * toast); the grant could then come back after a restart.
   */
  revokeGrant: (sessionId: string, toolName: string, target: string) => Promise<void>;
  /** Forgets a conversation's grants in memory. The saved grants go with the conversation on the Rust side. */
  clearChatGrants: (sessionId: string) => void;
  /** Turns a tool on or off for one chat. Other chats and the global state are not changed. */
  setChatToolEnabled: (sessionId: string, toolName: string, enabled: boolean) => void;
  /** True unless the tool is switched off for this chat. */
  isToolEnabledInChat: (sessionId: string, toolName: string) => boolean;
  /** Forgets a conversation's per-chat tool switches. Its grants are kept: they are cleared by `clearChatToolSettings`. */
  clearChatSwitches: (sessionId: string) => void;
  /** Forgets a conversation's grants and per-chat tool switches, when the conversation is deleted. */
  clearChatToolSettings: (sessionId: string) => void;
}

/** Tool settings: each tool's state, the folders the file tools may read, the search sources and per-chat grants. */
/** The registry list from the backend, with the app's own tools. */
async function readTools(): Promise<ToolSpec[]> {
  return withAppTools(await listTools());
}

/** The load in flight, if any. `ensureLoaded` callers share it, so parallel callers do not read the settings twice. */
let pendingLoad: Promise<void> | null = null;

export const useToolStore = create<ToolStoreState>((set, get) => ({
  states: {},
  dispatchStates: {},
  allowedFolders: [],
  tools: [],
  searchSources: [],
  enabledSearchSources: [],
  renderPages: true,
  loaded: false,
  loadError: null,
  chatGrants: {},
  chatDisabled: {},

  load: async () => {
    set({ loadError: null });
    try {
      const [tools, allowedFolders, searchSources, enabledSearchSources, renderPages] =
        await Promise.all([
          readTools(),
          loadAllowedFolders(),
          listSearchSources(),
          loadSearchSourceIds(),
          loadRenderPages(),
        ]);
      const names = tools.map((tool) => tool.name);
      const [states, dispatchStates] = await Promise.all([
        loadToolStates(names),
        loadDispatchToolStates(names),
      ]);
      // A state the user set while these reads were in flight is newer than the read: it is kept.
      set((current) => ({
        tools,
        allowedFolders,
        searchSources,
        enabledSearchSources,
        renderPages,
        states: { ...states, ...current.states },
        dispatchStates: { ...dispatchStates, ...current.dispatchStates },
        loaded: true,
        loadError: null,
      }));
    } catch (err) {
      console.warn("[tools] Tool settings unavailable:", err);
      set({ loaded: false, loadError: err });
    }
  },

  ensureLoaded: async () => {
    if (get().loaded) return;
    // `load` catches its own errors, so this promise does not reject.
    pendingLoad ??= get()
      .load()
      .finally(() => {
        pendingLoad = null;
      });
    await pendingLoad;
  },

  refreshTools: async () => {
    try {
      const tools = await readTools();
      const names = tools.map((tool) => tool.name);
      const [fresh, freshDispatch] = await Promise.all([
        loadToolStates(names),
        loadDispatchToolStates(names),
      ]);
      set((current) => ({
        tools,
        states: { ...fresh, ...current.states },
        dispatchStates: { ...freshDispatch, ...current.dispatchStates },
      }));
    } catch (err) {
      console.warn("[tools] Tool list refresh failed:", err);
    }
  },

  setState: async (name, state) => {
    try {
      await saveToolState(name, state);
    } catch (err) {
      toast.error(`Could not save the setting for ${toolLabel(name)}`, errorMessage(err));
      return;
    }
    set((current) => ({ states: { ...current.states, [name]: state } }));
  },

  setDispatchState: async (name, state) => {
    try {
      await saveDispatchToolState(name, state);
    } catch (err) {
      toast.error(`Could not save the Dispatch setting for ${toolLabel(name)}`, errorMessage(err));
      return;
    }
    set((current) => ({ dispatchStates: { ...current.dispatchStates, [name]: state } }));
  },

  setGroupOn: (scope, groupKey, tools, on) => {
    const write = groupWrites.then(() => writeGroupOn(scope, groupKey, tools, on, get, set));
    groupWrites = write;
    return write;
  },

  setRenderPages: async (on) => {
    try {
      await saveRenderPages(on);
    } catch (err) {
      toast.error("Could not save the setting for reading pages", errorMessage(err));
      return;
    }
    set({ renderPages: on });
  },

  addFolder: async (path) => {
    const { allowedFolders, loaded } = get();
    if (!loaded) {
      toast.error("Could not add the folder", "The tool settings have not loaded yet.");
      return false;
    }
    const next = addAllowedFolder(allowedFolders, path);
    if (next === allowedFolders) return false;
    return saveFolders(next, set);
  },

  removeFolder: async (path) => {
    const { allowedFolders, loaded } = get();
    if (!loaded) {
      toast.error("Could not remove the folder", "The tool settings have not loaded yet.");
      return;
    }
    const next = removeAllowedFolder(allowedFolders, path);
    if (next.length === allowedFolders.length) return;
    await saveFolders(next, set);
  },

  setSourceEnabled: (id, on) => {
    const write = sourceWrites.then(() => writeSourceEnabled(id, on, get, set));
    sourceWrites = write;
    return write;
  },

  loadGrants: async () => {
    try {
      const saved = await listToolGrants();
      set((current) => ({ chatGrants: withLoadedGrants(current.chatGrants, saved) }));
    } catch (err) {
      console.warn("[tools] Saved tool grants unavailable:", err);
    }
  },

  grantForChat: async (sessionId, toolName, target) => {
    const key = { sessionId, toolName, target };
    if (
      get()
        .grantsOf(sessionId)
        .some((grant) => sameGrant(grant, key))
    )
      return;
    const grant: ToolGrant = { ...key, createdAt: Date.now() };
    set((current) => ({ chatGrants: addGrantTo(current.chatGrants, grant) }));
    try {
      await addToolGrant(key);
    } catch (err) {
      console.warn("[tools] Could not save a tool grant:", err);
      toast.error("Could not save the approval", errorMessage(err));
    }
  },

  hasGrantFor: (sessionId, toolName, argumentsJson) => {
    const target = grantTargetOf(toolName, argumentsJson);
    return get()
      .grantsOf(sessionId)
      .some((grant) => grantCovers(grant, toolName, target));
  },

  grantsOf: (sessionId) => get().chatGrants[sessionId] ?? [],

  revokeGrant: async (sessionId, toolName, target) => {
    set((current) => ({
      chatGrants: removeGrantFrom(current.chatGrants, { sessionId, toolName, target }),
    }));
    try {
      await removeToolGrant({ sessionId, toolName, target });
    } catch (err) {
      console.warn("[tools] Could not remove a tool grant:", err);
      toast.error("Could not save the removed approval", errorMessage(err));
    }
  },

  clearChatGrants: (sessionId) => {
    set((current) => ({ chatGrants: removeGrantsOf(current.chatGrants, sessionId) }));
  },

  setChatToolEnabled: (sessionId, toolName, enabled) => {
    set((current) => {
      const others = (current.chatDisabled[sessionId] ?? []).filter((name) => name !== toolName);
      const disabled = enabled ? others : [...others, toolName];
      const { [sessionId]: _previous, ...rest } = current.chatDisabled;
      return { chatDisabled: disabled.length > 0 ? { ...rest, [sessionId]: disabled } : rest };
    });
  },

  isToolEnabledInChat: (sessionId, toolName) =>
    !(get().chatDisabled[sessionId] ?? []).includes(toolName),

  clearChatSwitches: (sessionId) => {
    set((current) => {
      const { [sessionId]: _cleared, ...rest } = current.chatDisabled;
      return { chatDisabled: rest };
    });
  },

  clearChatToolSettings: (sessionId) => {
    get().clearChatGrants(sessionId);
    get().clearChatSwitches(sessionId);
  },
}));

/** The grants without one conversation's entry. */
function removeGrantsOf(grants: GrantsBySession, sessionId: string): GrantsBySession {
  const { [sessionId]: _cleared, ...rest } = grants;
  return rest;
}

/** The last search source write. Each new write waits for it, so every write starts from the list the last one saved. */
let sourceWrites: Promise<void> = Promise.resolve();

/** The last group switch write. Each new one waits for it, so an off and an on run in the order they were clicked. */
let groupWrites: Promise<void> = Promise.resolve();

type StoreSetter = (partial: Partial<ToolStoreState>) => void;

/**
 * Turns a group on or off in one scope. Off saves each tool's state, then sets them all off. On restores the saved
 * states (or the defaults) and then forgets them, once they are written. Refuses until the settings have loaded, so
 * a save never works from empty states. Never rejects.
 */
async function writeGroupOn(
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
async function writeScopeStates(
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
async function saveFolders(next: string[], set: StoreSetter): Promise<boolean> {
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
async function writeSourceEnabled(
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
