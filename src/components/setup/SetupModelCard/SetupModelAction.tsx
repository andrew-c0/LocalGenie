import { Button, Spinner } from "@fluentui/react-components";
import { ArrowDownloadRegular, ChatRegular } from "@fluentui/react-icons";
import type { SetupModelState } from "../../../utils/setupModels";
import { LockedTooltip } from "../../ui/LockedTooltip/LockedTooltip";

export interface SetupModelActionProps {
  state: SetupModelState;
  /** Why Download is off, or null. */
  downloadLock: string | null;
  /** Why Load is off, or null. */
  loadLock: string | null;
  /** This model is being loaded now. */
  loading: boolean;
  /** Another model is loading, so Load waits. */
  busy: boolean;
  onDownload: () => void;
  onLoad: () => void;
}

/** The one action a model card's state allows: Download (or Try again), the disabled progress, Load, or Loaded. */
export function SetupModelAction({
  state,
  downloadLock,
  loadLock,
  loading,
  busy,
  onDownload,
  onLoad,
}: SetupModelActionProps) {
  if (state === "loaded") {
    return (
      <Button appearance="secondary" icon={<ChatRegular />} disabled>
        Loaded
      </Button>
    );
  }
  if (state === "installed") {
    return (
      <LockedTooltip reason={loadLock}>
        <Button
          appearance="primary"
          icon={loading ? <Spinner size="tiny" /> : <ChatRegular />}
          disabled={loadLock !== null || busy}
          onClick={onLoad}
        >
          {loading ? "Loading…" : "Load"}
        </Button>
      </LockedTooltip>
    );
  }
  if (state === "queued" || state === "downloading" || state === "importing") {
    return (
      <Button appearance="primary" disabled icon={<Spinner size="tiny" />}>
        Downloading
      </Button>
    );
  }
  return (
    <LockedTooltip reason={downloadLock}>
      <Button
        appearance="primary"
        icon={<ArrowDownloadRegular />}
        disabled={downloadLock !== null}
        onClick={onDownload}
      >
        {state === "failed" ? "Try again" : "Download"}
      </Button>
    </LockedTooltip>
  );
}
