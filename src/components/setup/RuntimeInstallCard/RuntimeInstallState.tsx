import { Button } from "@fluentui/react-components";
import { ArrowDownloadRegular } from "@fluentui/react-icons";
import type { DownloadItem } from "../../../stores/downloadStore";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { setupDownloadPercent, setupProgressLabel } from "../../../utils/setupModels";
import { Flex } from "../../ui/Flex/Flex";
import { ProgressBar } from "../../ui/ProgressBar/ProgressBar";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { Meta } from "../../ui/Typography/Typography";

interface RuntimeInstallStateProps {
  /** The install's drawer entry, or null when none was made. */
  entry: DownloadItem | null;
  /** The install is queued or running. */
  installing: boolean;
  onInstall: () => void;
}

/** The install's progress while it runs, the failure with its own Try again, else the Install button. */
export function RuntimeInstallState({ entry, installing, onInstall }: RuntimeInstallStateProps) {
  if (installing && entry) {
    const percent =
      entry.status === "downloading" ? setupDownloadPercent(entry.received, entry.total) : null;
    return (
      <Flex direction="column" gap="xs">
        <ProgressBar value={percent} color="cyan" />
        <Meta>{setupProgressLabel(entry)}</Meta>
      </Flex>
    );
  }
  if (entry?.status === "error") {
    return (
      <RetryBlock
        compact
        error={entry.error}
        subject={SERVICE_NAMES.github}
        lead="The install failed."
        onRetry={onInstall}
      />
    );
  }
  return (
    <Flex>
      <Button appearance="primary" icon={<ArrowDownloadRegular />} onClick={onInstall}>
        Install
      </Button>
    </Flex>
  );
}
