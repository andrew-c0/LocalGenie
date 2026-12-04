import { Switch } from "@fluentui/react-components";
import { useRuntimeNoticeStore } from "../../../stores/runtimeNoticeStore";
import { NOTIFY_RUNTIME_UPDATES_DEFAULT } from "../../../utils/runtimeUpdateNoticePrefs";
import { SettingRow } from "../../ui/SettingRow/SettingRow";

/** Turns desktop notifications for runtime updates on or off. Each new version is notified once. */
export default function RuntimeUpdateNoticeRow() {
  const notifyEnabled = useRuntimeNoticeStore((s) => s.notifyEnabled);
  const setNotifyEnabled = useRuntimeNoticeStore((s) => s.setNotifyEnabled);

  return (
    <SettingRow
      label="Notify me about runtime updates"
      help="Checked when the app starts and every 6 hours. Each new version is announced once."
    >
      <Switch
        aria-label="Notify me about runtime updates"
        checked={notifyEnabled ?? NOTIFY_RUNTIME_UPDATES_DEFAULT}
        disabled={notifyEnabled === null}
        onChange={(_, data) => setNotifyEnabled(data.checked)}
      />
    </SettingRow>
  );
}
