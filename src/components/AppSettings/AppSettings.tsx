import AppUpdateRows from "../settings/AppUpdateRows/AppUpdateRows";
import BackgroundRows from "../settings/BackgroundRows/BackgroundRows";
import RuntimeUpdateNoticeRow from "../settings/RuntimeUpdateNoticeRow/RuntimeUpdateNoticeRow";
import ServerGroup from "../settings/ServerGroup/ServerGroup";
import SetupGuideRow from "../settings/SetupGuideRow/SetupGuideRow";
import StorageGroup from "../settings/StorageGroup/StorageGroup";
import { SettingGroup } from "../ui/SettingGroup/SettingGroup";
import "./AppSettings.css";

/** Application & Runtime: the groups for General, Updates, the GenieX server and Data, one under the other. */
export default function AppSettings() {
  return (
    <div className="app-settings__column">
      <SettingGroup title="General">
        <SetupGuideRow />
        <BackgroundRows />
      </SettingGroup>
      <SettingGroup title="Updates">
        <AppUpdateRows />
        <RuntimeUpdateNoticeRow />
      </SettingGroup>
      <ServerGroup />
      <StorageGroup />
    </div>
  );
}
