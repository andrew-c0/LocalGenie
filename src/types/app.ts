// App and host info: platform, versions, storage, app updates, and the status tone.

/** Host details from the Rust `get_platform_info` command. */
export interface PlatformInfo {
  os: string;
  osVersion: string;
  arch: string;
  totalMemoryBytes: number;
}

/** The app's name, version and the Tauri runtime version, from the Tauri app API. */
export interface AppVersions {
  name: string;
  version: string;
  tauriVersion: string;
}

/** What the About page shows about the app and the host it runs on. */
export interface AppInfo {
  versions: AppVersions;
  platform: PlatformInfo;
}

/** When the uninstaller removes a storage location: always, only if the user ticks Delete the application data, or never. The card hides "never" rows. */
export type StorageUninstallPolicy = "always" | "optional" | "never";

/** One place LocalGenie keeps data on this device. `bytes` is 0 when the location is empty or was not measured. */
export interface StorageItem {
  id: string;
  path: string;
  bytes: number;
  exists: boolean;
  uninstall: StorageUninstallPolicy;
}

/** Every storage location the app knows about, measured by the backend. */
export interface StorageUsage {
  items: StorageItem[];
}

/** An app version the update feed announced. */
export interface AppUpdateInfo {
  version: string;
  /** The version running now. */
  currentVersion: string;
  /** Release notes as the feed gave them (markdown), or null. */
  notes: string | null;
  /** RFC 3339 publish date, or null. */
  date: string | null;
}

/** One step of an app update download, as the service maps the plugin's events. */
export type AppUpdateDownloadEvent =
  | { kind: "started"; contentLength: number | null }
  | { kind: "progress"; chunkLength: number }
  | { kind: "finished" };

/** Bytes of an app update download so far. `fraction` runs from 0 to 1, or is null while the total is unknown. */
export interface AppUpdateProgress {
  downloadedBytes: number;
  totalBytes: number | null;
  fraction: number | null;
}

/** The colour of a status badge. The shared StatusBadge maps each tone to a Fluent colour. */
export type StatusTone = "default" | "blue" | "cyan" | "purple" | "green" | "red" | "amber";
