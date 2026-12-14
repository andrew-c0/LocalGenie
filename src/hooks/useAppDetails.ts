import { getAppVersions } from "../services/appInfo";
import { getPlatformInfo } from "../services/system";
import type { AppInfo } from "../types";
import { type AsyncData, useAsyncData } from "./useAsyncData";

const APP_DETAILS_KEY = "app-details";

/**
 * The app's versions and the host platform. The read is local, so it shows no skeleton of a cloud load, but a
 * failed read keeps its error and a retry, so each About tile can show it.
 */
export function useAppDetails(): AsyncData<AppInfo> {
  return useAsyncData(APP_DETAILS_KEY, readAppDetails);
}

async function readAppDetails(): Promise<AppInfo> {
  const [versions, platform] = await Promise.all([getAppVersions(), getPlatformInfo()]);
  return { versions, platform };
}
