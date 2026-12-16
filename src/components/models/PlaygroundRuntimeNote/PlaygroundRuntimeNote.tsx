import { Button } from "@fluentui/react-components";
import { WarningRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { useRuntimeLocks } from "../../../hooks/useRuntimeLocks";
import type { PlaygroundLocalGroup } from "../../../utils/playgroundLocalModels";
import { runtimeNeedOf } from "../../../utils/playgroundModelsCatalog";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

/**
 * The note that a tool's runtime is missing, with a button to Settings > Runtimes. Nothing shows when the runtime
 * is installed. The models can still be downloaded; only running them needs the runtime.
 */
export function PlaygroundRuntimeNote({ group }: { group: PlaygroundLocalGroup }) {
  const navigate = useNavigate();
  const lockedReason = useRuntimeLocks()(runtimeNeedOf(group));
  if (!lockedReason) return null;

  return (
    <SettingsRowCard
      title="Runtime needed to run these models"
      description={lockedReason}
      icon={<WarningRegular />}
    >
      <Button appearance="secondary" onClick={() => navigate("/settings/runtimes")}>
        Open Runtimes
      </Button>
    </SettingsRowCard>
  );
}
