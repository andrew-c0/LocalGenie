import { Button, Spinner, Tooltip } from "@fluentui/react-components";
import type { ReactNode } from "react";
import type { RuntimeUpdateInfo } from "../../../../types";
import type { RuntimeRowState } from "../../../../utils/runtimeRows";

interface RuntimeHeaderActionProps {
  displayName: string;
  state: RuntimeRowState;
  /** Set when a newer release exists; names the version in the Update tooltip. */
  update: RuntimeUpdateInfo | undefined;
  /** An uninstall is running from this row: a spinner takes the button's place. */
  removing: boolean;
  onInstall: () => void;
}

/** The one button at the end of a runtime's header: Install, Update, or a spinner while it is being removed. */
export function RuntimeHeaderAction({
  displayName,
  state,
  update,
  removing,
  onInstall,
}: RuntimeHeaderActionProps): ReactNode {
  if (removing) return <Spinner size="tiny" aria-label={`Removing ${displayName}`} />;

  switch (state.primaryAction) {
    case "install":
      return (
        <Button appearance="primary" onClick={onInstall} disabled={state.primaryDisabled}>
          Install
        </Button>
      );
    case "update":
      return (
        <Tooltip
          content={update ? `Update to ${update.latestVersion}` : "Update"}
          relationship="description"
        >
          <Button appearance="primary" onClick={onInstall} disabled={state.primaryDisabled}>
            Update
          </Button>
        </Tooltip>
      );
    case "none":
      return null;
  }
}
