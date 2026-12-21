import { Button, Card } from "@fluentui/react-components";
import { openExternal } from "../../../services/system";
import type { AppUpdateStatus } from "../../../stores/appUpdateStore";
import type { AppUpdateInfo, AppUpdateProgress } from "../../../types";
import { progressLabel, trimReleaseNotes } from "../../../utils/appUpdate";
import {
  type DistributionChannel,
  MICROSOFT_STORE_URL,
  updateActions,
} from "../../../utils/distribution";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { Flex } from "../../ui/Flex/Flex";
import { MarkdownContent } from "../../ui/MarkdownContent/MarkdownContent";
import { ProgressBar } from "../../ui/ProgressBar/ProgressBar";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";

interface AppUpdateAvailableProps {
  update: AppUpdateInfo;
  /** How this build was installed: a direct build installs here, a Store build links to the Store. */
  channel: DistributionChannel | null;
  status: AppUpdateStatus;
  progress: AppUpdateProgress;
  /** The download or install failed; the card shows the retry block instead of the button. */
  installFailed: boolean;
  onInstall: () => void;
}

/**
 * The announced version: its release notes, the download progress while it runs, and the button that
 * downloads, installs and restarts. On a Store build the button opens the Store listing instead, since the
 * Store installs the update. Shown only while an update is known.
 */
export function AppUpdateAvailable({
  update,
  channel,
  status,
  progress,
  installFailed,
  onInstall,
}: AppUpdateAvailableProps) {
  const busy = status === "downloading" || status === "installing";
  const notes = trimReleaseNotes(update.notes);
  const actions = updateActions(channel);

  const openStore = () => {
    openExternal(MICROSOFT_STORE_URL).catch((err: unknown) =>
      toast.error("Could not open the Microsoft Store", errorMessage(err)),
    );
  };

  return (
    <Card appearance="filled">
      <Flex direction="column" gap="s">
        <BodyStrong>
          {actions.openStore
            ? "A new version is available"
            : `Version ${update.version} is available`}
        </BodyStrong>
        {notes && <MarkdownContent>{notes}</MarkdownContent>}
        {actions.installInApp && status === "downloading" && (
          <Flex direction="column" gap="xs">
            <ProgressBar
              value={progress.fraction === null ? null : progress.fraction * 100}
              color="cyan"
            />
            <Meta>{progressLabel(progress)}</Meta>
          </Flex>
        )}
        {actions.installInApp && status === "installing" && (
          <Meta>Installing the update. LocalGenie restarts when it is done.</Meta>
        )}
        {actions.installInApp && !installFailed && (
          <Flex>
            <Button appearance="primary" disabled={busy} onClick={onInstall}>
              Download and restart
            </Button>
          </Flex>
        )}
        {actions.openStore && (
          <Flex direction="column" gap="xs">
            <Flex>
              <Button appearance="primary" onClick={openStore}>
                Open Microsoft Store
              </Button>
            </Flex>
            <Meta>The Store may take a little while to offer a new version.</Meta>
          </Flex>
        )}
      </Flex>
    </Card>
  );
}
