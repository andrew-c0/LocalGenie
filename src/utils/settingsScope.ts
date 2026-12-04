/** The two views of Settings > Inference & Sampling: the settings for all models, or for one model. */
export type SettingsScope = "all" | "perModel";

/** The labels of the view tabs, in the order it shows them. */
export const SETTINGS_SCOPE_OPTIONS: [SettingsScope, string][] = [
  ["all", "All models"],
  ["perModel", "Per model"],
];

/** One line under the tabs: what the visible view changes. */
export function scopeDescription(scope: SettingsScope): string {
  return scope === "all"
    ? "These apply whatever model is loaded."
    : "Each model keeps its own settings. Pick a model to edit its settings.";
}
