import { useEffect } from "react";
import { useNotificationSettingsStore } from "../../../stores/notificationSettingsStore";
import RuntimeUpdateNoticeRow from "../RuntimeUpdateNoticeRow/RuntimeUpdateNoticeRow";
import NotificationEnabledRow from "./NotificationEnabledRow";
import NotificationTestRow from "./NotificationTestRow";
import WindowsNotificationRow from "./WindowsNotificationRow";

/**
 * The Notifications section rows: the master switch, the runtime update notice switch (its state lives in its own
 * store), a test notice and a link to the Windows settings. Reads the saved master switch once when it opens.
 */
export default function NotificationRows() {
  const load = useNotificationSettingsStore((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <NotificationEnabledRow />
      <RuntimeUpdateNoticeRow />
      <NotificationTestRow />
      <WindowsNotificationRow />
    </>
  );
}
