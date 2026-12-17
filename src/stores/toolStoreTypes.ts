import type { SearchSourceInfo, ToolGrant, ToolSpec } from "../types";
import type { ToolState } from "../utils/toolAccess";
import type { GrantsBySession } from "../utils/toolGrants";
import type { ToolScope } from "../utils/toolScope";

// The tool store's shape: saved tool states, folders, tools, search sources, chat grants and per-chat switches, and its actions.

export interface ToolStoreState {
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
