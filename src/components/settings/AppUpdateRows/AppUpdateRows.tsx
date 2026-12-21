import { Button, Spinner } from "@fluentui/react-components";
import { ArrowSyncRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useDistributionChannel } from "../../../hooks/useDistributionChannel";
import { useRunningWork } from "../../../hooks/useRunningWork";
import { type AppUpdateStatus, useAppUpdateStore } from "../../../stores/appUpdateStore";
import { lastCheckedLabel } from "../../../utils/appUpdate";
import { appUpdateBlockers } from "../../../utils/appUpdateRunningWork";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { Body } from "../../ui/Typography/Typography";
import { AppUpdateAvailable } from "./AppUpdateAvailable";
import StoreUpdateRow from "./StoreUpdateRow";

/** The line under "Check now": the check in progress, the result, or when it last ran. */
function checkingCaption(status: AppUpdateStatus, lastCheckedAt: number | null): string {
  if (status === "checking") return "Checking for updates…";
  if (status === "upToDate") return "LocalGenie is up to date.";
  return lastCheckedLabel(lastCheckedAt);
}

/**
 * The manual check, the announced update with its install button and the failures. Installing asks first when
 * something would be cut off. Rows for the LocalGenie updates expander, which shows the version. A Store build
 * gets one calm row instead: the Store delivers its updates.
 */
export default function AppUpdateRows() {
  const status = useAppUpdateStore((s) => s.status);
  const update = useAppUpdateStore((s) => s.update);
  const channel = useDistributionChannel();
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

  if (channel === "store") return <StoreUpdateRow />;

  return (
    <>
      <SettingsRowCard
        title="Check for updates manually"
        description={checkCaption}
        icon={<ArrowSyncRegular />}
      >
        <Button
          appearance="secondary"
          disabled={busy}
          icon={checking ? <Spinner size="tiny" /> : undefined}
          onClick={() => void checkNow()}
        >
          {checking ? "Checking…" : "Check for updates"}
        </Button>
      </SettingsRowCard>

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
