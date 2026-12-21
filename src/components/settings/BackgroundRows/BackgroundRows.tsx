import { Switch } from "@fluentui/react-components";
import { AppsListRegular } from "@fluentui/react-icons";
import { useDistributionChannel } from "../../../hooks/useDistributionChannel";
import { useBackgroundStore } from "../../../stores/backgroundStore";
import type { BackgroundSettings } from "../../../types";
import { errorMessage } from "../../../utils/errorMessage";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import StartWithWindowsStoreRow from "./StartWithWindowsStoreRow";

/** What the switches show before the saved settings are read. They are disabled until then, and both are off. */
const SHOWN_BEFORE_LOAD: BackgroundSettings = { keepRunningInTray: false, startWithWindows: false };

/**
 * The App behavior expander: whether closing the window keeps LocalGenie in the tray, and whether it starts with
 * Windows. The switches are disabled until the saved settings are read. A Store build uses the Windows startup
 * entry instead of the direct build's switch, and never calls the direct command.
 */
export default function BackgroundRows() {
  const settings = useBackgroundStore((s) => s.settings);
  const loadError = useBackgroundStore((s) => s.loadError);
  const pendingSaves = useBackgroundStore((s) => s.pendingSaves);
  const setKeepRunningInTray = useBackgroundStore((s) => s.setKeepRunningInTray);
  const setStartWithWindows = useBackgroundStore((s) => s.setStartWithWindows);

  const channel = useDistributionChannel();
  const shown = settings ?? SHOWN_BEFORE_LOAD;
  const disabled = settings === null || pendingSaves > 0;

  return (
    <SettingsExpander
      title="App behavior"
      description="Keeping LocalGenie in the tray and starting it with Windows"
      icon={<AppsListRegular />}
    >
      <SettingsRowCard
        title="Keep running in the tray"
        help="Closing the window hides LocalGenie to the tray instead of quitting. Use Exit in the tray menu to quit. A loaded model keeps using memory while it runs."
      >
        <Switch
          aria-label="Keep running in the tray"
          checked={shown.keepRunningInTray}
          disabled={disabled}
          onChange={(_, data) => void setKeepRunningInTray(data.checked)}
        />
      </SettingsRowCard>
      {/* The direct switch is shown only once the channel is known, so a Store build never reaches its command. */}
      {channel === "store" && <StartWithWindowsStoreRow />}
      {channel === "direct" && (
        <SettingsRowCard
          title="Start with Windows"
          help="Starts LocalGenie hidden in the tray when you sign in to Windows."
        >
          <Switch
            aria-label="Start with Windows"
            checked={shown.startWithWindows}
            disabled={disabled}
            onChange={(_, data) => void setStartWithWindows(data.checked)}
          />
        </SettingsRowCard>
      )}
      {loadError !== null && (
        <SettingsRowCard
          title="Background settings could not be read"
          message={errorMessage(loadError)}
        />
      )}
    </SettingsExpander>
  );
}
