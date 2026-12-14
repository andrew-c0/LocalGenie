import { useMemo } from "react";
import { type AsyncData, useAsyncData } from "../../../hooks/useAsyncData";
import { getStorageUsage } from "../../../services/storage";
import { buildStorageView, type StorageView } from "../../../utils/storageUsage";

const STORAGE_KEY = "storage";

/**
 * The storage the app keeps on this device, as the view the Data section and its tile show. Read from the
 * backend, so a failure keeps its error and a retry.
 */
export function useStorageView(): AsyncData<StorageView> {
  const storage = useAsyncData(STORAGE_KEY, () => getStorageUsage());
  const items = storage.data?.items ?? null;
  const view = useMemo(() => (items ? buildStorageView(items) : null), [items]);
  return { status: storage.status, data: view, error: storage.error, retry: storage.retry };
}
