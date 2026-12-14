import type { DownloadItem } from "../stores/downloadStore";
import { isDownloadActive } from "../stores/downloadStore";
import type { RuntimeInfo, RuntimeUpdateInfo } from "../types";

/** An installed runtime with a newer release than the one installed. */
export interface RuntimeUpdateRow {
  id: string;
  name: string;
  installed: string;
  latest: string;
}

/** The installed runtimes whose latest release is newer. A runtime never checked has no entry and is left out. */
export function runtimeUpdatesOf(
  runtimes: readonly RuntimeInfo[] | null,
  updatesById: Record<string, RuntimeUpdateInfo>,
): RuntimeUpdateRow[] {
  if (runtimes === null) return [];
  return runtimes.flatMap((runtime) => {
    const update = updatesById[runtime.id];
    if (runtime.installedVersion === null || !update?.updateAvailable) return [];
    return [
      {
        id: runtime.id,
        name: runtime.displayName,
        installed: runtime.installedVersion,
        latest: update.latestVersion,
      },
    ];
  });
}

/** The downloads that are queued, transferring or importing, in the order the store holds them. */
export function activeDownloadsOf(downloads: readonly DownloadItem[]): DownloadItem[] {
  return downloads.filter((download) => isDownloadActive(download.status));
}

/** What a download is doing, in words for a row. A runtime is installed rather than downloaded. */
export function downloadStageOf(download: DownloadItem): string {
  if (download.runtime) {
    return download.status === "queued" ? "Waiting to install" : "Installing";
  }
  switch (download.status) {
    case "importing":
      return "Importing";
    case "downloading":
      return "Downloading";
    default:
      return "Waiting to download";
  }
}

/** The whole percent of a download that is transferring bytes, or null when it is not known. */
export function downloadPercentOf(download: DownloadItem): number | null {
  if (download.status !== "downloading") return null;
  if (!download.total || download.total <= 0) return null;
  return Math.round((download.received / download.total) * 100);
}

/** The figure at a download row's right: its whole percent while it transfers, else nothing. */
export function downloadFactOf(download: DownloadItem): string | undefined {
  const percent = downloadPercentOf(download);
  return percent === null ? undefined : `${percent}%`;
}
