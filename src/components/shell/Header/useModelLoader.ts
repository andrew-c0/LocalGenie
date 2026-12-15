import { useEffect, useState } from "react";
import { useTauriEvent } from "../../../hooks";
import { activateModel, reloadModel, unloadModels } from "../../../services/modelLoad";
import { useChatStore } from "../../../stores/chatStore";
import { type ComputeChoice, useModelStore } from "../../../stores/modelStore";
import { shortModelKey } from "../../../utils/modelKey";
import { toast } from "../../../utils/toast";
import { reportIfToolBusy } from "../../../utils/toolBusyToast";

/** Key used for `loading` while all models are being unloaded. */
export const LOADING_UNLOAD = "__unload__";

/**
 * Owns the model lifecycle shown in the top bar: selecting a model (loading it, or starting the server it
 * needs), switching the compute target and unloading. The load and the unload are the model layer's calls in
 * `services/modelLoad.ts`, which refuse while a tool swap uses the model memory. This hook adds the progress state,
 * the error text and the toasts the user waits on. Components read the results from the model store.
 */
export function useModelLoader() {
  const setServerStatus = useModelStore((s) => s.setServerStatus);
  const selectorOpen = useModelStore((s) => s.selectorOpen);
  const setSelectorOpen = useModelStore((s) => s.setSelectorOpen);
  const compute = useModelStore((s) => s.compute);
  const setCompute = useModelStore((s) => s.setCompute);
  const setServerOptions = useModelStore((s) => s.setServerOptions);

  /** Model name, or LOADING_UNLOAD, while an action is in progress. */
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A new popover session starts with no stale error.
  useEffect(() => {
    if (selectorOpen) setError(null);
  }, [selectorOpen]);

  // The server process exited on its own.
  useTauriEvent("server-stopped", () => {
    console.warn("[app] Server process exited unexpectedly");
    setServerStatus({ running: false, port: useModelStore.getState().serverPort, models: [] });
    setServerOptions(null);
    toast.error("GenieX server stopped", "The server process exited unexpectedly.");
  });

  /** Load a model and make it active. Starts or restarts the server first if its server settings differ. */
  const selectModel = async (name: string) => {
    const key = shortModelKey(name);
    try {
      const activated = await activateModel(name, () => {
        setLoading(name);
        setError(null);
      });
      setSelectorOpen(false);
      if (activated) {
        // The open chat, if any, records the model it now runs on.
        const activeId = useChatStore.getState().activeSessionId;
        if (activeId) useChatStore.getState().setSessionModel(activeId, name);
        const where = activated.compute ? ` on ${activated.compute.toUpperCase()}` : "";
        toast.success(`Model loaded${where}`, key);
      }
    } catch (err) {
      if (reportIfToolBusy(err)) return;
      setError(String(err));
      toast.error("Model failed to load", `${key}: ${String(err)}`);
    } finally {
      setLoading(null);
    }
  };

  /** Reload a model on the compute target the store holds now. The server restarts, so every model unloads first. */
  const reloadSelected = async (name: string) => {
    const key = shortModelKey(name);
    setLoading(name);
    setError(null);
    try {
      await reloadModel(name);
      setSelectorOpen(false);
      const loadedAs = useModelStore.getState().loadedCompute;
      const where = loadedAs ? ` on ${loadedAs.toUpperCase()}` : "";
      toast.success(`Model reloaded${where}`, key);
    } catch (err) {
      if (reportIfToolBusy(err)) return;
      setError(String(err));
      toast.error("Model failed to reload", `${key}: ${String(err)}`);
    } finally {
      setLoading(null);
    }
  };

  /**
   * Remember the compute target. It does not load or restart anything: the next Load or Reload uses it, and the
   * loaded model keeps its own target until then.
   */
  const changeCompute = (next: ComputeChoice) => {
    if (next === compute) return;
    setCompute(next);
  };

  /** Unload all models from the server (stops the server, the only unload mechanism). */
  const unloadAll = async () => {
    setLoading(LOADING_UNLOAD);
    setError(null);
    try {
      await unloadModels();
      toast.info("Models unloaded");
    } catch (err) {
      if (reportIfToolBusy(err)) return;
      setError(String(err));
      toast.error("Unload failed", String(err));
    } finally {
      setLoading(null);
    }
  };

  return { loading, error, selectModel, reloadSelected, changeCompute, unloadAll };
}
