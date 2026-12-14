import { create } from "zustand";
import type { ToolScope } from "../utils/toolScope";

interface ToolScopeState {
  /** The conversations the Settings > Tools page shows and sets: chats or Dispatch. */
  scope: ToolScope;
  setScope: (scope: ToolScope) => void;
}

/**
 * The Tools page's scope, kept here so the switch in the page header and the page's rows share it. Not saved:
 * it starts on chats each run.
 */
export const useToolScopeStore = create<ToolScopeState>((set) => ({
  scope: "chat",
  setScope: (scope) => set({ scope }),
}));
