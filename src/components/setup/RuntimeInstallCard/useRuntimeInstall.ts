import { useEffect } from "react";
import {
  type DownloadItem,
  isDownloadActive,
  runtimeDownloadId,
  useDownloadStore,
} from "../../../stores/downloadStore";
import { IDLE_UPDATE_CHECK, type UpdateCheck, useRuntimeStore } from "../../../stores/runtimeStore";
import type { RuntimeInfo } from "../../../types";

/** One runtime's install state, as a setup engine card shows it. */
export interface RuntimeInstall {
  /** The runtime's entry of the runtime list. Null until the list has been read. */
  runtime: RuntimeInfo | null;
  /** Why the runtime list could not be read, or null. */
  readError: string | null;
  installed: boolean;
  /** The install's drawer entry, or null when none was made. */
  entry: DownloadItem | null;
  /** The install is queued or running in the drawer. */
  installing: boolean;
  /** The latest release, once the check has run. */
  latestVersion: string | null;
  /** The check state of the latest release. */
  latestCheck: UpdateCheck;
  /** Queues the install (or a new attempt after a failure) in the Downloads drawer. */
  install: () => void;
  /** Checks the latest release again. */
  recheckLatest: () => void;
  /** Reads the runtime list again. */
  reloadRuntimes: () => void;
}

/**
 * One runtime's install for a setup engine card. It reads the shared runtime store and queues the install in the
 * drawer, as Settings > Runtimes does, at the latest release when the check found one. The check runs once the
 * list is known, and again on "Try again".
 */
export function useRuntimeInstall(runtimeId: string): RuntimeInstall {
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const readError = useRuntimeStore((s) => s.readError);
  const updatesById = useRuntimeStore((s) => s.updatesById);
  const updateChecks = useRuntimeStore((s) => s.updateChecks);
  const entry = useDownloadStore(
    (s) => s.downloads.find((d) => d.id === runtimeDownloadId(runtimeId)) ?? null,
  );

  const runtime = runtimes?.find((r) => r.id === runtimeId) ?? null;
  const latestCheck = updateChecks[runtimeId] ?? IDLE_UPDATE_CHECK;
  const latestVersion = updatesById[runtimeId]?.latestVersion ?? null;
  const checkStatus = latestCheck.status;

  // The startup check may not have run for this list (it failed, or the list was read later): check once.
  useEffect(() => {
    if (runtimes !== null && checkStatus === "idle") {
      void useRuntimeStore.getState().checkUpdate(runtimeId);
    }
  }, [runtimes, checkStatus, runtimeId]);

  const install = () => {
    useDownloadStore.getState().enqueueRuntime({
      runtimeId,
      displayName: runtime?.displayName ?? runtimeId,
      version: latestVersion ?? undefined,
    });
  };

  return {
    runtime,
    readError,
    installed: runtime?.installedVersion != null,
    entry,
    installing: entry !== null && isDownloadActive(entry.status),
    latestVersion,
    latestCheck,
    install,
    recheckLatest: () => void useRuntimeStore.getState().checkUpdate(runtimeId),
    reloadRuntimes: () => void useRuntimeStore.getState().refresh(),
  };
}
