import { useCallback, useEffect, useState } from "react";
import * as db from "../../services/database";
import * as geniex from "../../services/geniex";
import { useModelStore } from "../../stores/modelStore";
import { staleDownloadNames } from "../../utils/modelRemoval";
import { toast } from "../../utils/toast";

/**
 * Forgets the download records of models GenieX no longer has, then puts its list in the store. The records
 * go first: a model page reads them again when the list changes.
 */
async function forgetRemovedModels(): Promise<void> {
  const installed = await geniex.listModels();
  const records = await db.listDownloadedModels();
  const stale = staleDownloadNames(
    records.map((r) => r.name),
    installed.map((m) => m.name),
  );
  await Promise.all(stale.map((name) => db.deleteDownloadedModel(name)));
  useModelStore.getState().setModels(installed);
}

/** Re-reads the installed models from GenieX into the store. */
async function refreshInstalledModels(): Promise<void> {
  const updated = await geniex.listModels();
  useModelStore.getState().setModels(updated);
}

/**
 * The actions of the Installed page: the list is read on arrival (so a deleted model leaves it), then remove
 * and Clean cache. Their errors are kept for the page's banner, so a failure is never silent.
 */
export function useInstalledModelActions() {
  const [error, setError] = useState<string | null>(null);
  const [downloadedMeta, setDownloadedMeta] = useState<Map<string, db.DbDownloadedModel>>(
    new Map(),
  );

  useEffect(() => {
    // The page works from the models already in the store, so a failed read here is not shown.
    (async () => {
      try {
        await refreshInstalledModels();
        const rows = await db.listDownloadedModels();
        setDownloadedMeta(new Map(rows.map((r) => [r.name, r])));
      } catch {
        // Ignored: the list keeps what the store already holds.
      }
    })();
  }, []);

  const removeModel = useCallback(async (name: string) => {
    setError(null);
    try {
      await geniex.removeModel(name);
      toast.success("Model removed", name);
      await db.deleteDownloadedModel(name);
      setDownloadedMeta((prev) => {
        const next = new Map(prev);
        next.delete(name);
        return next;
      });
      await refreshInstalledModels();
    } catch (err) {
      setError(String(err));
      toast.error("Could not remove model", `${name}: ${String(err)}`);
    }
  }, []);

  const cleanCache = useCallback(async () => {
    setError(null);
    try {
      await geniex.cleanModels();
      await forgetRemovedModels();
      setDownloadedMeta(new Map());
    } catch (err) {
      setError(String(err));
    }
  }, []);

  return { downloadedMeta, error, removeModel, cleanCache };
}
