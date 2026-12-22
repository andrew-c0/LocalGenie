import { Button } from "@fluentui/react-components";
import { openExternal } from "../../../services/system";
import { errorMessage } from "../../../utils/errorMessage";
import { WINDOWS_NOTIFICATION_SETTINGS_URL } from "../../../utils/notificationPrefs";
import { toast } from "../../../utils/toast";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

/** Opens the Windows notification settings, where notices can be muted or the app's notices turned off. */
export default function WindowsNotificationRow() {
  const openSettings = () => {
    openExternal(WINDOWS_NOTIFICATION_SETTINGS_URL).catch((err: unknown) =>
      toast.error("Could not open Windows settings", errorMessage(err)),
    );
  };

  return (
    <SettingsRowCard
      title="Windows notifications"
      description="Windows can mute LocalGenie notices or hide them with Focus assist."
    >
      <Button appearance="secondary" onClick={openSettings}>
        Open Windows notification settings
      </Button>
    </SettingsRowCard>
  );
}
