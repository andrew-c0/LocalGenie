import { useCallback, useEffect, useState } from "react";
import * as db from "../../services/database";
import { reloadModel } from "../../services/modelLoad";
import { defaultSettings } from "../../stores/modelStore";
import { useRamEstimateStore } from "../../stores/ramEstimateStore";
import type { StoredModelSettings } from "../../types";
import { settingsChanged } from "../../utils/settingsSaveStatus";
import { withSystemBlocks } from "../../utils/systemPrompt";
import { toast } from "../../utils/toast";
import { reportIfToolBusy } from "../../utils/toolBusyToast";

/** A save action in progress. Null when idle. */
type SaveAction = "save" | "saveAndLoad";

export interface ModelSettingsForm {
  settings: StoredModelSettings;
  update: <K extends keyof StoredModelSettings>(key: K, value: StoredModelSettings[K]) => void;
  /** The model's own context length, or null when it is not known. */
  nativeContext: number | null;
  pending: SaveAction | null;
  /** The edits differ from the saved settings. */
  dirty: boolean;
  /** Deletes the model's saved settings and puts the form back to the defaults. */
  reset: () => Promise<void>;
  /** Writes the settings and tells the user to reload the model to use them. */
  save: () => Promise<void>;
  /** Writes the settings, then reloads the model with them. Does not reload when the write failed. */
  saveAndLoad: () => Promise<void>;
}

/**
 * Edit state for one model's settings: the saved values, the edits and the save actions.
 *
 * @param model the model name as shown (used to reload it)
 * @param settingsKey the model's settings key, or "" when no model is selected
 */
export function useModelSettingsForm(model: string, settingsKey: string): ModelSettingsForm {
  const [settings, setSettings] = useState<StoredModelSettings>({ ...defaultSettings });
  // The settings as last loaded or saved. The edits are compared with it.
  const [saved, setSaved] = useState<StoredModelSettings>({ ...defaultSettings });
  const [nativeContext, setNativeContext] = useState<number | null>(null);
  const [pending, setPending] = useState<SaveAction | null>(null);

  // Load saved settings and the model's own context window whenever the selected model changes.
  useEffect(() => {
    if (!settingsKey) return;
    db.loadModelSettings(settingsKey)
      .then((loaded) => {
        const next = withSystemBlocks({ ...defaultSettings, ...loaded });
        setSettings(next);
        setSaved(next);
      })
      .catch(() => {});
    db.loadNativeContext(settingsKey)
      .then(setNativeContext)
      .catch(() => setNativeContext(null));
  }, [settingsKey]);

  const update = useCallback(
    <K extends keyof StoredModelSettings>(key: K, value: StoredModelSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  /** Deletes the model's saved settings and puts the form back to the defaults. */
  const reset = useCallback(async () => {
    if (!settingsKey || pending) return;
    try {
      // An empty object removes every saved key for the model (see `model_settings::save`).
      await db.saveModelSettings(settingsKey, {});
      // The context window sets the KV part of the RAM estimate.
      void useRamEstimateStore.getState().refresh();
      setSettings({ ...defaultSettings });
      setSaved({ ...defaultSettings });
      toast.success("Model settings reset", "The saved settings were deleted.");
    } catch (err) {
      toast.error("Model settings not reset", String(err));
    }
  }, [settingsKey, pending]);

  /** Writes the settings. Returns false when the write failed, after showing the error. */
  const write = useCallback(async (): Promise<boolean> => {
    try {
      await db.saveModelSettings(settingsKey, settings);
      setSaved(settings);
      void useRamEstimateStore.getState().refresh();
      return true;
    } catch (err) {
      toast.error("Model settings not saved", String(err));
      return false;
    }
  }, [settingsKey, settings]);

  const save = useCallback(async () => {
    if (!settingsKey || pending) return;
    setPending("save");
    try {
      if (await write()) {
        toast.success("Model settings saved", "To use the settings, reload the model.");
      }
    } finally {
      setPending(null);
    }
  }, [settingsKey, pending, write]);

  const saveAndLoad = useCallback(async () => {
    if (!settingsKey || pending) return;
    setPending("saveAndLoad");
    try {
      if (!(await write())) return;
      try {
        // Load parameters only apply at load time. Reload reads the settings just written.
        await reloadModel(model);
        toast.success("Model reloaded", "It now uses the saved settings.");
      } catch (err) {
        if (!reportIfToolBusy(err)) toast.error("Model failed to reload", String(err));
      }
    } finally {
      setPending(null);
    }
  }, [model, settingsKey, pending, write]);

  const dirty = settingsChanged(saved, settings);

  return { settings, update, nativeContext, pending, dirty, reset, save, saveAndLoad };
}
