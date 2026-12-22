import { Button } from "@fluentui/react-components";
import { useState } from "react";
import { notifyResult } from "../../../services/notifications";
import { useNotificationSettingsStore } from "../../../stores/notificationSettingsStore";
import { type NotifyResult, testNotificationView } from "../../../utils/notificationPrefs";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

const TEST_TITLE = "LocalGenie test";
const TEST_BODY = "Desktop notifications are working.";

/**
 * Sends one test notice through the same path as every other notice, and shows the outcome under the row. Off
 * switch: the button is disabled and the row says why.
 */
export default function NotificationTestRow() {
  const enabled = useNotificationSettingsStore((s) => s.enabled);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<NotifyResult | null>(null);
  const view = testNotificationView(result, enabled);

  const sendTest = async () => {
    setSending(true);
    setResult(await notifyResult(TEST_TITLE, TEST_BODY));
    setSending(false);
  };

  return (
    <SettingsRowCard
      title="Send a test notification"
      description="Sends a notice now to check the setup."
      message={view.message}
      messageTone={view.tone}
    >
      <Button
        appearance="secondary"
        disabled={enabled !== true || sending}
        onClick={() => void sendTest()}
      >
        {sending ? "Sending…" : "Send test"}
      </Button>
    </SettingsRowCard>
  );
}
