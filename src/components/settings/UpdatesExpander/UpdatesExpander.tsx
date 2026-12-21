import { ArrowDownloadRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useAppDetails } from "../../../hooks/useAppDetails";
import { useAppUpdateStore } from "../../../stores/appUpdateStore";
import { hasAnnouncedUpdate } from "../../../utils/appUpdate";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import AppUpdateRows from "../AppUpdateRows/AppUpdateRows";
import RuntimeUpdateNoticeRow from "../RuntimeUpdateNoticeRow/RuntimeUpdateNoticeRow";

/**
 * The LocalGenie updates expander. Its header shows the running version; open, it holds the runtime update
 * notice switch, the manual check and the announced update. It opens by itself when an app update is out, and
 * once the user has opened or closed it, their choice holds.
 */
export default function UpdatesExpander() {
  const details = useAppDetails();
  const announced = useAppUpdateStore((s) => hasAnnouncedUpdate(s.update, s.channel));
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const open = userOpen ?? announced;
  const version = details.data?.versions.version ?? (details.status === "loading" ? "..." : "—");

  return (
    <SettingsExpander
      title="LocalGenie"
      description="Check for new versions and install them"
      icon={<ArrowDownloadRegular />}
      value={version}
      open={open}
      onOpenChange={setUserOpen}
    >
      <RuntimeUpdateNoticeRow />
      <AppUpdateRows />
    </SettingsExpander>
  );
}
