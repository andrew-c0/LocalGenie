import { Button } from "@fluentui/react-components";
import { PaintBrushRegular, PersonVoiceRegular, PuzzlePieceRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import geniexLogo from "../../../../assets/geniex-logo.png";
import { useRuntimeBusy } from "../../../../hooks/useRuntimeBusy";
import type { UpdateCheck } from "../../../../stores/runtimeStore";
import type { RuntimeInfo, RuntimeUpdateInfo } from "../../../../types";
import { SERVICE_NAMES } from "../../../../utils/networkError";
import { SD_CPP_RUNTIME_ID } from "../../../../utils/playground";
import { runtimeRoleOf } from "../../../../utils/runtimeRoles";
import { runtimeFactsLine, runtimeRowState } from "../../../../utils/runtimeRows";
import { GENIEX_RUNTIME_ID } from "../../../../utils/runtimeSpecifics";
import type { RuntimeDetail } from "../../../../utils/runtimeVersionDetails";
import { SHERPA_RUNTIME_ID } from "../../../../utils/speech";
import { Flex } from "../../../ui/Flex/Flex";
import { RetryBlock } from "../../../ui/RetryBlock/RetryBlock";
import { SettingsExpander } from "../../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { RuntimeFactRows } from "./RuntimeFactRows";
import { RuntimeHeaderAction } from "./RuntimeHeaderAction";
import "./RuntimeCard.css";

/** The icon for a runtime, by registry id. A runtime not listed here gets a generic icon. */
const RUNTIME_ICONS: Record<string, ReactNode> = {
  [GENIEX_RUNTIME_ID]: <img src={geniexLogo} alt="" />,
  [SD_CPP_RUNTIME_ID]: <PaintBrushRegular />,
  [SHERPA_RUNTIME_ID]: <PersonVoiceRegular />,
};

interface RuntimeCardProps {
  runtime: RuntimeInfo;
  /** Undefined when the update check for this runtime failed or has not run. */
  update: RuntimeUpdateInfo | undefined;
  /** Where this runtime's update check stands: checking shows a placeholder, failed shows a retry line. */
  updateCheck: UpdateCheck;
  /** Extra rows under the details, from `useRuntimeDetails`. */
  details: RuntimeDetail[];
  onInstall: () => void;
  onUninstall: () => void;
  /** Re-reads the runtime list. Offered while the runtime is not installed. */
  onCheckAgain: () => void;
  /** Checks this runtime's latest release again. Offered when the check failed. */
  onRecheckUpdate: () => void;
}

/**
 * One runtime as an expander row: its icon, name and a line of facts (version, role, source), with the Install or
 * Update button at the end of the header. Opened, it shows what the runtime runs, its latest release and source,
 * and the Uninstall (or Check again) button, which waits while the runtime is busy. A failed update check shows
 * its retry line under the row, so it is visible without opening it.
 */
export default function RuntimeCard({
  runtime,
  update,
  updateCheck,
  details,
  onInstall,
  onUninstall,
  onCheckAgain,
  onRecheckUpdate,
}: RuntimeCardProps) {
  const { installing, removing } = useRuntimeBusy(runtime.id);
  const role = runtimeRoleOf(runtime.id);
  const state = runtimeRowState({
    installed: runtime.installedVersion !== null,
    update,
    installing,
    removing,
  });

  return (
    <Flex direction="column" gap="xs">
      <SettingsExpander
        title={runtime.displayName}
        description={runtimeFactsLine(runtime, role?.role)}
        icon={
          <span className="runtime-card__tile" aria-hidden="true">
            {RUNTIME_ICONS[runtime.id] ?? <PuzzlePieceRegular />}
          </span>
        }
        control={
          <RuntimeHeaderAction
            displayName={runtime.displayName}
            state={state}
            update={update}
            removing={removing}
            onInstall={onInstall}
          />
        }
      >
        <RuntimeFactRows
          runs={role?.runs}
          repo={runtime.repo}
          update={update}
          checking={updateCheck.status === "checking"}
          details={details}
        />
        {state.showUninstall && (
          <SettingsRowCard
            title="Uninstall"
            description="Remove the installed files. You can install it again later."
          >
            <Button appearance="secondary" disabled={state.actionsDisabled} onClick={onUninstall}>
              Uninstall
            </Button>
          </SettingsRowCard>
        )}
        {state.showCheckAgain && (
          <SettingsRowCard title="Check again" description="Read the runtime list again.">
            <Button appearance="secondary" disabled={state.actionsDisabled} onClick={onCheckAgain}>
              Check again
            </Button>
          </SettingsRowCard>
        )}
      </SettingsExpander>
      {updateCheck.status === "failed" && (
        // A failed check does not block install or uninstall: it only offers a retry line under the row.
        <RetryBlock
          compact
          lead="Could not check for updates."
          error={updateCheck.error}
          subject={SERVICE_NAMES.github}
          onRetry={onRecheckUpdate}
        />
      )}
    </Flex>
  );
}
