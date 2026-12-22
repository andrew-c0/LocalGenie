import BackgroundRows from "../settings/BackgroundRows/BackgroundRows";
import NotificationRows from "../settings/NotificationRows/NotificationRows";
import ReplyStatsRow from "../settings/ReplyStatsRow/ReplyStatsRow";
import ServerGroup from "../settings/ServerGroup/ServerGroup";
import SetupGuideRow from "../settings/SetupGuideRow/SetupGuideRow";
import ThemeRow from "../settings/ThemeRow/ThemeRow";
import UpdatesExpander from "../settings/UpdatesExpander/UpdatesExpander";
import { Flex } from "../ui/Flex/Flex";
import { SettingsSection } from "../ui/SettingsSection/SettingsSection";

/**
 * Application & Runtime: General, Notifications, the GenieX server and Updates, each a subtitle over its rows. The Data
 * storage group moves to About in a later step, so it is not shown here.
 */
export default function AppSettings() {
  return (
    <Flex direction="column" gap="xl">
      <SettingsSection title="General">
        <ThemeRow />
        <ReplyStatsRow />
        <BackgroundRows />
        <SetupGuideRow />
      </SettingsSection>
      <SettingsSection title="Notifications">
        <NotificationRows />
      </SettingsSection>
      <SettingsSection title="Server">
        <ServerGroup />
      </SettingsSection>
      <SettingsSection title="Updates">
        <UpdatesExpander />
      </SettingsSection>
    </Flex>
  );
}
