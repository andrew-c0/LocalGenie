import { useEffect, useRef, useState } from "react";
import * as db from "../../services/database";
import { defaultSettings } from "../../stores/modelStore";
import { useRamEstimateStore } from "../../stores/ramEstimateStore";
import type { StoredModelSettings } from "../../types";
import { type AutoSaver, createAutoSaver } from "../../utils/autoSave";
import { errorMessage } from "../../utils/errorMessage";
import {
  loadTimeSettingsOf,
  type ModelNumberKey,
  modelNumberRule,
} from "../../utils/modelSettings";
import { createSerialQueue } from "../../utils/serialQueue";
import { numberProblem, withProblem } from "../../utils/settingProblems";
import { withSystemBlocks } from "../../utils/systemPrompt";
import { toast } from "../../utils/toast";

/** Every read and write of model settings goes through this queue, so they run in the order they were made. */
const settingsQueue = createSerialQueue();

/** The pause after the last change to a slider or a number field before it is written. */
export const SETTLE_DELAY_MS = 400;

/** A write waiting for the saver: the model it is for, and the settings to save for that model. */
interface PendingSave {
  key: string;
  settings: StoredModelSettings;
}

/** Why a typed value is not saved, by setting. */
export type SettingProblems = Partial<Record<keyof StoredModelSettings, string>>;

export interface ModelSettingsForm {
  /** The settings shown: the saved ones once `isReady`, the defaults before that. */
  settings: StoredModelSettings;
  /** True once the saved settings have been read. Nothing can be edited before that. */
  isReady: boolean;
  /** The raw error of a failed read, or null. */
  loadError: string | null;
  /** The model's own context length, or null when it is not known. */
  nativeContext: number | null;
  problems: SettingProblems;
  /** Sets a setting and saves it after a short pause. For sliders. */
  change: <K extends keyof StoredModelSettings>(key: K, value: StoredModelSettings[K]) => void;
  /** Sets a setting and saves it at once. For switches, dropdowns and text fields (on blur). */
  changeNow: <K extends keyof StoredModelSettings>(key: K, value: StoredModelSettings[K]) => void;
  /** Sets a typed number after checking it. A number that fails the check shows its problem and is not saved. */
  changeNumber: (key: ModelNumberKey, value: number | null) => void;
  /**
   * Puts the settings back to the defaults and saves that. With `keepLoadTime`, the settings that apply at load
   * time keep their saved values (a loaded model cannot change them).
   */
  resetToDefaults: (keepLoadTime: boolean) => void;
}

/** Writes the whole set of one model's settings, then refreshes the RAM estimate that depends on them. */
async function writeSettings({ key, settings }: PendingSave): Promise<void> {
  await db.saveModelSettings(key, settings);
  void useRamEstimateStore.getState().refresh();
}

/**
 * The edit state of one model's settings. Each change is saved without a Save button: sliders after a short pause,
 * switches and dropdowns at once, and text on blur (see the field components). Writes run one at a time. The
 * caller keys the component by the model, so the pending writes of one model are flushed before the next loads.
 *
 * @param settingsKey the model's settings key, under which its settings are saved
 */
export function useModelSettingsForm(settingsKey: string): ModelSettingsForm {
  const [settings, setSettings] = useState<StoredModelSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nativeContext, setNativeContext] = useState<number | null>(null);
  const [problems, setProblems] = useState<SettingProblems>({});
  const [saver] = useState<AutoSaver<PendingSave>>(() =>
    createAutoSaver<PendingSave>({
      write: writeSettings,
      delayMs: SETTLE_DELAY_MS,
      queue: settingsQueue,
      onError: (err) => toast.error("Model settings not saved", errorMessage(err)),
    }),
  );
  // The settings as the latest edit left them. Edits read this, so two changes in one moment do not lose one.
  const latest = useRef<StoredModelSettings | null>(null);

  useEffect(() => {
    let active = true;
    settingsQueue(() => db.loadModelSettings(settingsKey))
      .then((loaded) => {
        if (!active) return;
        const next = withSystemBlocks({ ...defaultSettings, ...loaded });
        latest.current = next;
        setSettings(next);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(errorMessage(err));
      });
    db.loadNativeContext(settingsKey)
      .then((value) => {
        if (active) setNativeContext(value);
      })
      .catch(() => {
        if (active) setNativeContext(null);
      });
    return () => {
      active = false;
    };
  }, [settingsKey]);

  // Leaving the page or the model writes a change that still waits.
  useEffect(() => () => saver.flush(), [saver]);

  /** Sets one setting in the latest settings and in the shown ones. Null before the load. */
  const setSetting = <K extends keyof StoredModelSettings>(
    key: K,
    value: StoredModelSettings[K],
  ): StoredModelSettings | null => {
    const base = latest.current;
    if (base === null) return null;
    const next: StoredModelSettings = { ...base, [key]: value };
    latest.current = next;
    setSettings(next);
    return next;
  };

  const change: ModelSettingsForm["change"] = (key, value) => {
    const next = setSetting(key, value);
    if (next) saver.schedule({ key: settingsKey, settings: next });
  };

  const changeNow: ModelSettingsForm["changeNow"] = (key, value) => {
    const next = setSetting(key, value);
    if (next) saver.commit({ key: settingsKey, settings: next });
  };

  const changeNumber: ModelSettingsForm["changeNumber"] = (key, value) => {
    const { range, optional } = modelNumberRule(key, nativeContext);
    const problem = numberProblem(range, value, optional);
    setProblems((prev) => withProblem(prev, key, problem));
    if (problem === null) change(key, value ?? undefined);
  };

  const resetToDefaults: ModelSettingsForm["resetToDefaults"] = (keepLoadTime) => {
    const base = latest.current;
    if (base === null) return;
    // An empty set removes every saved key for the model (see `model_settings::save`).
    const kept: StoredModelSettings = keepLoadTime ? loadTimeSettingsOf(base) : {};
    const next = withSystemBlocks({ ...defaultSettings, ...kept });
    latest.current = next;
    setSettings(next);
    setProblems({});
    saver.cancel();
    saver.commit({ key: settingsKey, settings: kept });
  };

  return {
    settings: settings ?? defaultSettings,
    isReady: settings !== null,
    loadError,
    nativeContext,
    problems,
    change,
    changeNow,
    changeNumber,
    resetToDefaults,
  };
}
