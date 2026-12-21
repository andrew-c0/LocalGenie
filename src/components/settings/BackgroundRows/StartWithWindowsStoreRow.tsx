import { Switch } from "@fluentui/react-components";
import { useEffect } from "react";
import { useStartupTaskStore } from "../../../stores/startupTaskStore";
import { STORE_STARTUP_NOTE, startupTaskRowView } from "../../../utils/startupTask";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

/**
 * "Start with Windows" on a Microsoft Store build. The switch shows the entry as Windows reports it, read each time
 * the row opens, so a change made in Windows shows here. Windows or the organization can lock it, and then the
 * row says why. An unavailable entry hides the row.
 */
export default function StartWithWindowsStoreRow() {
  const status = useStartupTaskStore((s) => s.status);
  const load = useStartupTaskStore((s) => s.load);
  const setEnabled = useStartupTaskStore((s) => s.setEnabled);

  useEffect(() => {
    void load();
  }, [load]);

  const view = startupTaskRowView(status);
  if (!view.visible) return null;

  return (
    <SettingsRowCard
      title="Start with Windows"
      description={STORE_STARTUP_NOTE}
      message={view.message}
      messageTone={view.messageTone ?? "neutral"}
    >
      <Switch
        aria-label="Start with Windows"
        checked={view.checked}
        disabled={view.disabled}
        onChange={(_, data) => void setEnabled(data.checked)}
      />
    </SettingsRowCard>
  );
}
