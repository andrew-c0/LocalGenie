import { Switch } from "@fluentui/react-components";
import { useBackgroundStore } from "../../../stores/backgroundStore";
import type { BackgroundSettings } from "../../../types";
import { errorMessage } from "../../../utils/errorMessage";
import { SettingRow } from "../../ui/SettingRow/SettingRow";
import { Meta } from "../../ui/Typography/Typography";

/** What the switches show before the saved settings are read. They are disabled until then, and both are off. */
const SHOWN_BEFORE_LOAD: BackgroundSettings = { keepRunningInTray: false, startWithWindows: false };

/** Whether closing the window keeps LocalGenie in the tray, and whether it starts with Windows. */
export default function BackgroundRows() {
  const settings = useBackgroundStore((s) => s.settings);
  const loadError = useBackgroundStore((s) => s.loadError);
  const pendingSaves = useBackgroundStore((s) => s.pendingSaves);
  const setKeepRunningInTray = useBackgroundStore((s) => s.setKeepRunningInTray);
  const setStartWithWindows = useBackgroundStore((s) => s.setStartWithWindows);

  const shown = settings ?? SHOWN_BEFORE_LOAD;
  const disabled = settings === null || pendingSaves > 0;

  return (
    <>
      <SettingRow
        label="Keep running in the tray"
        help="Closing the window hides LocalGenie to the tray instead of quitting. Use Exit in the tray menu to quit. A loaded model keeps using memory while it runs."
      >
        <Switch
          aria-label="Keep running in the tray"
          checked={shown.keepRunningInTray}
          disabled={disabled}
          onChange={(_, data) => void setKeepRunningInTray(data.checked)}
        />
      </SettingRow>
      <SettingRow
        label="Start with Windows"
        help="Starts LocalGenie hidden in the tray when you sign in to Windows."
      >
        <Switch
          aria-label="Start with Windows"
          checked={shown.startWithWindows}
          disabled={disabled}
          onChange={(_, data) => void setStartWithWindows(data.checked)}
        />
      </SettingRow>
      {loadError !== null && (
        <Meta>Background settings could not be read: {errorMessage(loadError)}</Meta>
      )}
    </>
  );
}
