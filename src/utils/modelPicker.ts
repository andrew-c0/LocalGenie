import type { ComputeChoice } from "../stores/modelStore";
import type { ModelInfo } from "../types";
import { shortModelKey } from "./modelKey";

/** The label and the hint of each compute target, as the model popover shows them. */
export const COMPUTE_CHOICE_META: Record<ComputeChoice, { label: string; hint: string }> = {
  npu: { label: "NPU", hint: "Hexagon HTP — fastest, most efficient" },
  gpu: { label: "GPU", hint: "Adreno OpenCL path" },
  cpu: { label: "CPU", hint: "Baseline; slowest but always available" },
};

/** The last path segment of a model name, for example `model` in `org/model`. */
export function baseNameOf(name: string): string {
  return name.split("/").pop() ?? name;
}

/** True when the server lists the model (by its key, so a precision suffix does not matter). */
export function isModelLoaded(model: ModelInfo, loadedNames: readonly string[]): boolean {
  const key = shortModelKey(model.name);
  return loadedNames.some((loaded) => shortModelKey(loaded) === key);
}

export interface ModelGroups {
  loaded: ModelInfo[];
  installed: ModelInfo[];
}

/**
 * The models the list shows, split into the loaded ones and the installed ones that are not loaded. The query
 * matches the base name, ignoring case; an empty query keeps every model.
 */
export function groupPickerModels(
  models: readonly ModelInfo[],
  loadedNames: readonly string[],
  query: string,
): ModelGroups {
  const needle = query.trim().toLowerCase();
  const groups: ModelGroups = { loaded: [], installed: [] };
  for (const model of models) {
    if (needle && !baseNameOf(model.name).toLowerCase().includes(needle)) continue;
    if (isModelLoaded(model, loadedNames)) groups.loaded.push(model);
    else groups.installed.push(model);
  }
  return groups;
}

export interface SelectionInput {
  models: readonly ModelInfo[];
  /** The model the user picked in this popover session, or null when none. */
  pickedName: string | null;
  /** The store's active model. The store keeps a short name, so the base names are compared. */
  activeName: string | null;
  loadedNames: readonly string[];
}

/**
 * The model the popover's details show. A pick wins. Otherwise the active model, then the first loaded model, then
 * the first model in the list. Null when there are no models.
 */
export function selectedModelOf({
  models,
  pickedName,
  activeName,
  loadedNames,
}: SelectionInput): ModelInfo | null {
  const picked = pickedName === null ? undefined : models.find((m) => m.name === pickedName);
  if (picked) return picked;

  const activeKey = activeName === null ? null : shortModelKey(activeName);
  const active =
    activeKey === null ? undefined : models.find((m) => shortModelKey(m.name) === activeKey);
  if (active) return active;

  const loaded = models.find((m) => isModelLoaded(m, loadedNames));
  return loaded ?? models[0] ?? null;
}

export type PickerActionId = "load" | "reload" | "unload";

export interface PickerAction {
  id: PickerActionId;
  label: string;
  /** The first action is the primary one; the rest are secondary. */
  appearance: "primary" | "secondary";
}

export interface PickerActionInput {
  /** The selected model, with whether the server has it loaded. Null when nothing is selected. */
  selected: { loaded: boolean } | null;
  /** The compute target the loaded model runs on. Null when unknown or nothing is loaded. */
  loadedCompute: ComputeChoice | null;
  /** The compute target the next load uses (the store's remembered choice). */
  compute: ComputeChoice;
  /** True when any model is loaded, so the server can be unloaded. */
  anyLoaded: boolean;
}

/**
 * The buttons the popover's details show, primary first.
 * - The selected model is loaded on the chosen compute target: Unload.
 * - It is loaded on another target: Reload on the chosen target, then Unload.
 * - It is not loaded: Load model, then Unload when another model is loaded.
 * - Nothing selected: only Unload, when something is loaded.
 */
export function pickerActionsOf({
  selected,
  loadedCompute,
  compute,
  anyLoaded,
}: PickerActionInput): PickerAction[] {
  const unload: PickerAction = { id: "unload", label: "Unload", appearance: "secondary" };
  if (selected === null) return anyLoaded ? [{ ...unload, appearance: "primary" }] : [];

  if (!selected.loaded) {
    const load: PickerAction = { id: "load", label: "Load model", appearance: "primary" };
    return anyLoaded ? [load, unload] : [load];
  }

  const mismatch = loadedCompute !== null && loadedCompute !== compute;
  if (mismatch) {
    return [
      {
        id: "reload",
        label: `Reload on ${COMPUTE_CHOICE_META[compute].label}`,
        appearance: "primary",
      },
      unload,
    ];
  }
  return [{ ...unload, appearance: "primary" }];
}

/**
 * The text of an empty model list: no match for the filter, else no models installed. With no CLI the reason bar
 * says why, so no text is given then.
 */
export function emptyPickerText(query: string, cliLocked: boolean): string | null {
  if (query.trim()) return `No models match "${query.trim()}".`;
  return cliLocked ? null : "No models installed yet.";
}
