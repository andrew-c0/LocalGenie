import type { RuntimeInfo, RuntimeUpdateInfo } from "../types";

/**
 * Pure rules for one runtime row in Settings > Runtimes: which header button shows, whether the expanded
 * actions wait, and the text of its facts line. No state and no I/O here.
 */

/** The header button of a runtime row: Install when it is not installed, Update when a newer release exists. */
export type RuntimePrimaryAction = "install" | "update" | "none";

export interface RuntimeRowState {
  primaryAction: RuntimePrimaryAction;
  /** The header button waits while the install or update is queued or running, or the runtime is being removed. */
  primaryDisabled: boolean;
  /** Installed runtimes offer Uninstall in the expanded area. */
  showUninstall: boolean;
  /** Runtimes that are not installed offer Check again in the expanded area. */
  showCheckAgain: boolean;
  /** Uninstall and Check again wait while the runtime is busy: installing, updating or being removed. */
  actionsDisabled: boolean;
}

export interface RuntimeRowInput {
  installed: boolean;
  /** The latest release, when its check succeeded; undefined when the check failed or has not run. */
  update: RuntimeUpdateInfo | undefined;
  /** An install or update is queued or running in the Downloads drawer. */
  installing: boolean;
  /** An uninstall is running from this row. */
  removing: boolean;
}

/** What a runtime row shows and which of its buttons are enabled, from its install and update state. */
export function runtimeRowState({
  installed,
  update,
  installing,
  removing,
}: RuntimeRowInput): RuntimeRowState {
  const busy = installing || removing;
  const updateAvailable = installed && update?.updateAvailable === true;
  let primaryAction: RuntimePrimaryAction = "none";
  if (!removing) {
    if (!installed) primaryAction = "install";
    else if (updateAvailable) primaryAction = "update";
  }
  return {
    primaryAction,
    primaryDisabled: busy,
    showUninstall: installed,
    showCheckAgain: !installed,
    actionsDisabled: busy,
  };
}

/**
 * The facts line under a runtime's name: its version (or "Not installed"), the role it plays and its source,
 * separated by bars. A missing role is left out.
 */
export function runtimeFactsLine(
  runtime: Pick<RuntimeInfo, "installedVersion" | "repo">,
  roleName: string | undefined,
): string {
  return [runtime.installedVersion ?? "Not installed", roleName, runtime.repo]
    .filter(Boolean)
    .join(" | ");
}

/** The latest release as the expanded row says it: the version, or "Not known" when the check has not found one. */
export function latestReleaseText(latestVersion: string | undefined): string {
  return latestVersion ? `Version ${latestVersion}` : "Not known";
}
