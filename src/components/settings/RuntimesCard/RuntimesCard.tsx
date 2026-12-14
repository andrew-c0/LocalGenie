import { useState } from "react";
import { useDownloadStore } from "../../../stores/downloadStore";
import type { RuntimeInfo } from "../../../types";
import { sortEngines } from "../../../utils/runtimeRoles";
import { uninstallMessage } from "../../../utils/runtimeSpecifics";
import { uninstallRuntimeNow } from "../../../utils/runtimeUninstall";
import { refreshAfterRuntimeChange } from "../../../utils/runtimeUsage";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonRows } from "../../ui/Skeletons/SkeletonRows";
import RuntimeCard from "./RuntimeCard/RuntimeCard";
import { useRuntimeCatalog } from "./useRuntimeCatalog";
import { useRuntimeDetails } from "./useRuntimeDetails";

/**
 * Settings > Runtimes: one expander row per runtime, in one list, the chat engine first. Install and update are
 * queued in the Downloads drawer, which runs them. Uninstall runs from the opened row after a confirmation: the
 * row is busy until it ends, and a toast reports the result. A failed read shows a retry; the list shows a
 * skeleton while it loads.
 */
export default function RuntimesCard() {
  const catalog = useRuntimeCatalog();
  const details = useRuntimeDetails();
  const enqueueRuntime = useDownloadStore((s) => s.enqueueRuntime);
  const [uninstallTarget, setUninstallTarget] = useState<RuntimeInfo | null>(null);

  if (catalog.loadError) {
    return (
      <RetryBlock
        error={catalog.loadError}
        subject="LocalGenie runtimes"
        lead="Could not read the runtimes."
        onRetry={catalog.reload}
      />
    );
  }
  if (!catalog.runtimes) return <SkeletonRows count={3} />;

  const handleUninstallConfirm = (runtime: RuntimeInfo) => {
    setUninstallTarget(null);
    void uninstallRuntimeNow(runtime);
  };

  return (
    <Flex direction="column" gap="xs">
      {sortEngines(catalog.runtimes).map((runtime) => {
        const update = catalog.updatesById[runtime.id];
        return (
          <RuntimeCard
            key={runtime.id}
            runtime={runtime}
            update={update}
            updateCheck={catalog.updateCheckOf(runtime.id)}
            details={details[runtime.id] ?? []}
            onInstall={() =>
              enqueueRuntime({
                runtimeId: runtime.id,
                displayName: runtime.displayName,
                version: update?.latestVersion,
              })
            }
            onUninstall={() => setUninstallTarget(runtime)}
            onCheckAgain={() => void refreshAfterRuntimeChange(runtime.id)}
            onRecheckUpdate={() => catalog.recheckUpdate(runtime.id)}
          />
        );
      })}
      {uninstallTarget && (
        <ConfirmDialog
          title={`Uninstall ${uninstallTarget.displayName}?`}
          message={uninstallMessage(uninstallTarget.id)}
          confirmLabel="Uninstall"
          onConfirm={() => handleUninstallConfirm(uninstallTarget)}
          onCancel={() => setUninstallTarget(null)}
        />
      )}
    </Flex>
  );
}
