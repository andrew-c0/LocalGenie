import { Switch } from "@fluentui/react-components";
import { DataBarVerticalRegular } from "@fluentui/react-icons";
import { useReplyStatsStore } from "../../../stores/replyStatsStore";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

/** One switch for every reply: its statistics line (model speed and timings) shows in chats and Dispatch, or not. */
export default function ReplyStatsRow() {
  const show = useReplyStatsStore((s) => s.show);
  const setShow = useReplyStatsStore((s) => s.setShow);

  return (
    <SettingsRowCard
      title="Show reply statistics"
      description="The speed and timings under each reply, in chats and Dispatch."
      icon={<DataBarVerticalRegular />}
    >
      <Switch
        aria-label="Show reply statistics"
        checked={show}
        onChange={(_, data) => setShow(data.checked)}
      />
    </SettingsRowCard>
  );
}
