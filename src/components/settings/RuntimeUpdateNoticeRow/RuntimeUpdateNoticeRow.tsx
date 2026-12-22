import { Switch } from "@fluentui/react-components";
import { AlertRegular } from "@fluentui/react-icons";
import { useNotificationSettingsStore } from "../../../stores/notificationSettingsStore";
import { useRuntimeNoticeStore } from "../../../stores/runtimeNoticeStore";
import { NOTIFY_RUNTIME_UPDATES_DEFAULT } from "../../../utils/runtimeUpdateNoticePrefs";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

/**
 * Turns desktop notifications for runtime updates on or off. Each new version is notified once. While the master
 * desktop notification switch is off, the row says so; its own switch still saves.
 */
export default function RuntimeUpdateNoticeRow() {
  const notifyEnabled = useRuntimeNoticeStore((s) => s.notifyEnabled);
  const setNotifyEnabled = useRuntimeNoticeStore((s) => s.setNotifyEnabled);
  const desktopEnabled = useNotificationSettingsStore((s) => s.enabled);

  return (
    <SettingsRowCard
      title="Notify me about runtime updates"
      help="Checked when the app starts and every 6 hours. Each new version is announced once."
      icon={<AlertRegular />}
      message={
        desktopEnabled === false ? "Desktop notifications are off, so none are shown." : null
      }
      messageTone="neutral"
    >
      <Switch
        aria-label="Notify me about runtime updates"
        checked={notifyEnabled ?? NOTIFY_RUNTIME_UPDATES_DEFAULT}
        disabled={notifyEnabled === null}
        onChange={(_, data) => setNotifyEnabled(data.checked)}
      />
    </SettingsRowCard>
  );
}
