import { Button, Spinner } from "@fluentui/react-components";
import { useState } from "react";
import { useAppInfo } from "../../../hooks/useAppInfo";
import { useRunningWork } from "../../../hooks/useRunningWork";
import { type AppUpdateStatus, useAppUpdateStore } from "../../../stores/appUpdateStore";
import { lastCheckedLabel } from "../../../utils/appUpdate";
import { appUpdateBlockers } from "../../../utils/appUpdateRunningWork";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SettingRow } from "../../ui/SettingRow/SettingRow";
import { Body } from "../../ui/Typography/Typography";
import { AppUpdateAvailable } from "./AppUpdateAvailable";

/** The line under "Check now": the check in progress, the result, or when it last ran. */
function checkingCaption(status: AppUpdateStatus, lastCheckedAt: number | null): string {
  if (status === "checking") return "Checking for updates…";
  if (status === "upToDate") return "LocalGenie is up to date.";
  return lastCheckedLabel(lastCheckedAt);
}

/**
 * The running version, when it was last checked, a manual check and the announced update with its
 * install button. Installing asks first when something would be cut off. Rows for an Updates group.
 */
export default function AppUpdateRows() {
  const info = useAppInfo();
  const status = useAppUpdateStore((s) => s.status);
  const update = useAppUpdateStore((s) => s.update);
  const progress = useAppUpdateStore((s) => s.progress);
  const lastCheckedAt = useAppUpdateStore((s) => s.lastCheckedAt);
  const error = useAppUpdateStore((s) => s.error);
  const errorAction = useAppUpdateStore((s) => s.errorAction);
  const checkNow = useAppUpdateStore((s) => s.checkNow);
  const installUpdate = useAppUpdateStore((s) => s.installUpdate);
  const runningWork = useRunningWork();
  const blockers = appUpdateBlockers(runningWork);
  const [confirming, setConfirming] = useState(false);

  const checking = status === "checking";
  const busy = checking || status === "downloading" || status === "installing";
  const checkCaption = checkingCaption(status, lastCheckedAt);
  const checkFailed = status === "error" && errorAction === "check";
  const installFailed = status === "error" && errorAction === "install";

  const requestInstall = () => {
    if (blockers.length > 0) setConfirming(true);
    else void installUpdate();
  };

  return (
    <>
      <SettingRow label="Version">
        <Body>{info?.versions.version ?? "..."}</Body>
      </SettingRow>
      {/* The caption always has a line, so the checking state does not move the rows below. */}
      <SettingRow label="Check now" caption={checkCaption}>
        <Button
          appearance="secondary"
          disabled={busy}
          icon={checking ? <Spinner size="tiny" /> : undefined}
          onClick={() => void checkNow()}
        >
          {checking ? "Checking…" : "Check for updates"}
        </Button>
      </SettingRow>

      {checkFailed && (
        <RetryBlock
          compact
          error={error}
          subject={SERVICE_NAMES.github}
          lead="Could not check for updates."
          onRetry={() => void checkNow()}
        />
      )}
      {update && (
        <AppUpdateAvailable
          update={update}
          status={status}
          progress={progress}
          installFailed={installFailed}
          onInstall={requestInstall}
        />
      )}
      {installFailed && (
        <RetryBlock
          compact
          error={error}
          subject={SERVICE_NAMES.github}
          lead="The update could not be installed."
          onRetry={requestInstall}
        />
      )}

      {confirming && update && (
        <ConfirmDialog
          title="Install the update and restart?"
          message={
            <Flex direction="column" gap="s">
              <Body>
                LocalGenie restarts to install version {update.version}. These are still running,
                and the restart stops them:
              </Body>
              {blockers.map((line) => (
                <Body key={line}>{line}</Body>
              ))}
            </Flex>
          }
          confirmLabel="Continue anyway"
          onConfirm={() => {
            setConfirming(false);
            void installUpdate();
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}
