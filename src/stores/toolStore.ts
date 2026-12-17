import { create } from "zustand";
import { addToolGrant, listToolGrants, removeToolGrant } from "../services/toolGrants";
import {
  loadAllowedFolders,
  loadDispatchToolStates,
  loadRenderPages,
  loadSearchSourceIds,
  loadToolStates,
  saveDispatchToolState,
  saveRenderPages,
  saveToolState,
} from "../services/toolSettings";
import { listSearchSources, listTools } from "../services/tools";
import type { ToolGrant, ToolSpec } from "../types";
import { withAppTools } from "../utils/appTools";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";
import { addAllowedFolder, removeAllowedFolder } from "../utils/toolAccess";
import {
  addGrantTo,
  type GrantsBySession,
  grantCovers,
  grantTargetOf,
  removeGrantFrom,
  sameGrant,
  withLoadedGrants,
} from "../utils/toolGrants";
import { toolLabel } from "../utils/toolLines";
import type { ToolStoreState } from "./toolStoreTypes";
import { saveFolders, writeGroupOn, writeSourceEnabled } from "./toolStoreWrites";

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
