import { sameModel } from "./modelSettings";

/** The scan actions under the per-model picker. Settings save by themselves, so there is no save action. */
export type SettingsAction = "scan" | "reloadAndScan" | "cancelScan";

export interface SettingsButton {
  action: SettingsAction;
  label: string;
  appearance: "primary" | "secondary";
}

export interface SettingsButtonState {
  /** The model the server has loaded, or null when none is loaded. */
  loadedModel: string | null;
  /** The model shown in the settings. */
  selectedModel: string;
  /** A scan of the selected model is running. Only Cancel is offered then. */
  scanning: boolean;
}

/**
 * Scan buttons beside the model picker.
 *
 * - Scanning: Cancel scan only.
 * - Scan capabilities: when the selected model is the loaded one. It runs against the loaded model.
 * - Reload & Scan: otherwise. It reloads the selected model with the scan's fixed setup, then scans it.
 */
export function settingsButtons({
  loadedModel,
  selectedModel,
  scanning,
}: SettingsButtonState): SettingsButton[] {
  if (scanning) {
    return [{ action: "cancelScan", label: "Cancel scan", appearance: "secondary" }];
  }
  if (loadedModel !== null && sameModel(loadedModel, selectedModel)) {
    return [{ action: "scan", label: "Scan capabilities", appearance: "secondary" }];
  }
  return [{ action: "reloadAndScan", label: "Reload & Scan", appearance: "secondary" }];
}
