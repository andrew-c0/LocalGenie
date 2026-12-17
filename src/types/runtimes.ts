// Playground runtimes installed from Settings > Runtimes: info, updates and install progress.

// Playground runtimes (optional local engines installed from Settings > Runtimes). Camel case, as
// the Rust side serialises them. `services/runtimes.ts` wraps the commands.

/**
 * One runtime the app knows about. `installedVersion` is null when not installed. `installedAt` is when the app
 * installed it (epoch ms), or null when not installed or when there is no stored record (the GenieX CLI).
 */
export interface RuntimeInfo {
  id: string;
  displayName: string;
  repo: string;
  installedVersion: string | null;
  installedAt: number | null;
}

/** Installed and latest release of one runtime, from its GitHub `releases/latest`. */
export interface RuntimeUpdateInfo {
  id: string;
  installedVersion: string | null;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
}

/**
 * Stages of a runtime install. `installing` is the wait for the install itself to finish, such as the
 * silent GenieX setup running; it has no byte count.
 */
export type RuntimeInstallStage =
  "checking" | "downloading" | "verifying" | "extracting" | "installing" | "done" | "error";

/** One `runtime-install-progress` event. `total` is 0 when the size is not known. */
export interface RuntimeInstallProgress {
  id: string;
  stage: RuntimeInstallStage;
  received: number;
  total: number;
  message: string;
}
