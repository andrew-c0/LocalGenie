import { useEffect, useState } from "react";
import * as db from "../services/database";
import { useModelStore } from "../stores/modelStore";
import type { DispatchSampling } from "../utils/dispatchSampling";
import { withDispatchWindow } from "../utils/dispatchSampling";
import {
  contextWindowFor,
  engineOf,
  hasFixedContext,
  modelSettingsKey,
} from "../utils/modelSettings";

/** Whose window: a chat's (the model's own) or a Dispatch conversation's (the Dispatch window when it is set). */
type ContextWindowScope = "chat" | "dispatch";

/**
 * Takes a scope and reads the loaded model; `useContextWindowForModel` takes a model name instead. The context window in tokens for the loaded model: the saved setting, else the model's own (stored with
 * the downloaded-model row). The Dispatch scope uses the Dispatch window, the same way a Dispatch request does (see
 * `withDispatchWindow`: the profile's window, never below the minimum, clamped to the model). Null when neither is
 * known. Re-read when the model,
 * the list or the server changes, since a reload can change the setting.
 */
export function useContextWindowForScope(scope: ContextWindowScope = "chat"): number | null {
  const activeModelId = useModelStore((s) => s.activeModelId);
  const models = useModelStore((s) => s.models);
  const serverStatus = useModelStore((s) => s.serverStatus);
  const [contextWindow, setContextWindow] = useState<number | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: models and server status are the triggers, the values are read from the DB
  useEffect(() => {
    if (!activeModelId) {
      setContextWindow(null);
      return;
    }
    const key = modelSettingsKey(activeModelId);
    const profile: Promise<DispatchSampling | null> =
      scope === "dispatch" ? db.loadDispatchSampling() : Promise.resolve(null);
    let cancelled = false;
    Promise.all([db.loadModelSettings(key), db.loadNativeContext(key), profile])
      .then(([saved, native, dispatchProfile]) => {
        if (cancelled) return;
        const state = useModelStore.getState();
        const model = state.models.find((m) => modelSettingsKey(m.name) === key);
        const windowed = dispatchProfile
          ? withDispatchWindow(saved, dispatchProfile, native, hasFixedContext(engineOf(model)))
          : saved;
        setContextWindow(contextWindowFor(windowed, native));
      })
      .catch(() => {
        if (!cancelled) setContextWindow(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeModelId, models, serverStatus, scope]);

  return contextWindow;
}
