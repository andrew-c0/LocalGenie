import { Switch } from "@fluentui/react-components";
import { useNotificationSettingsStore } from "../../../stores/notificationSettingsStore";
import { NOTIFICATIONS_ENABLED_DEFAULT } from "../../../utils/notificationPrefs";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

/** The master switch: turns every desktop notice from the app on or off. */
export default function NotificationEnabledRow() {
  const enabled = useNotificationSettingsStore((s) => s.enabled);
  const setEnabled = useNotificationSettingsStore((s) => s.setEnabled);

  return (
    <SettingsRowCard
      title="Desktop notifications"
      description="Shown while the window is hidden or in the tray."
      help="Notices come from LocalGenie itself, so there is no browser-style permission prompt to allow. Windows can still mute them; see Windows notification settings below."
    >
      <Switch
        aria-label="Desktop notifications"
        checked={enabled ?? NOTIFICATIONS_ENABLED_DEFAULT}
        disabled={enabled === null}
        onChange={(_, data) => void setEnabled(data.checked)}
      />
    </SettingsRowCard>
  );
}
