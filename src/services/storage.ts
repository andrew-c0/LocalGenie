import { invoke } from "@tauri-apps/api/core";
import type { StorageUsage } from "../types";

/** Measure the places LocalGenie keeps data on this device, with the uninstall policy of each. */
export async function getStorageUsage(): Promise<StorageUsage> {
  return invoke("storage_usage");
}

/** Open the folder of one storage item (by its id) in the file explorer. */
export async function openStorageFolder(id: string): Promise<void> {
  return invoke("storage_open_folder", { id });
}

/**
 * Store builds only: deletes the app's own data (conversations, Dispatch, settings, benchmarks, runtimes, logs).
 * The backend closes the app right after it returns, so the caller does nothing more after a success.
 */
export async function deleteStoreData(): Promise<void> {
  return invoke("store_data_delete");
}
