/**
 * The views of Settings > Inference & Sampling: the settings for all models, the settings of one model, or the
 * settings of every Dispatch conversation.
 */
export type SettingsScope = "all" | "perModel" | "dispatch";

/** The labels of the view tabs, in the order it shows them. */
export const SETTINGS_SCOPE_OPTIONS: [SettingsScope, string][] = [
  ["all", "All models"],
  ["perModel", "Per model"],
  ["dispatch", "Dispatch"],
];

/** One line under the tabs: what the visible view changes. */
export function scopeDescription(scope: SettingsScope): string {
  switch (scope) {
    case "all":
      return "These apply whatever model is loaded.";
    case "perModel":
      return "Each model keeps its own settings. Pick a model to edit its settings.";
    case "dispatch":
      return "These apply to every Dispatch conversation, whatever model is loaded.";
  }
}

/** The route state that opens Settings > Inference & Sampling on the Dispatch view (the Dispatch landing sends it). */
export const DISPATCH_SETTINGS_STATE = { scope: "dispatch" } as const;

/** The view a route's state asks for: the Dispatch view when it says so, else the settings for all models. */
export function scopeFromState(state: unknown): SettingsScope {
  if (typeof state === "object" && state !== null && "scope" in state) {
    return state.scope === "dispatch" ? "dispatch" : "all";
  }
  return "all";
}
