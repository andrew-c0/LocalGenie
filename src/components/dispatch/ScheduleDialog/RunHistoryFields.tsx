import { Switch } from "@fluentui/react-components";
import type { ScheduleDraft } from "../../../utils/dispatchScheduleForm";
import { HISTORY_OFF_HELP, HISTORY_ON_HELP } from "../../../utils/scheduledRun";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

interface RunHistoryFieldsProps {
  sameConversation: boolean;
  useHistory: boolean;
  onChange: (patch: Partial<ScheduleDraft>) => void;
}

/**
 * The two switches that say how runs relate to each other: whether they share one conversation, and whether the model
 * sees the earlier runs in it. The second is shown only while the first is on.
 */
export function RunHistoryFields({
  sameConversation,
  useHistory,
  onChange,
}: RunHistoryFieldsProps) {
  return (
    <Flex direction="column" gap="xs">
      <Switch
        label="Keep runs in one conversation"
        checked={sameConversation}
        onChange={(_, data) => onChange({ sameConversation: data.checked })}
      />
      <Meta>
        {sameConversation
          ? "Each run adds to one conversation, with a divider before it."
          : "Each run starts a new conversation."}
      </Meta>
      {sameConversation && (
        <>
          <Switch
            label="Use earlier runs as context"
            checked={useHistory}
            onChange={(_, data) => onChange({ useHistory: data.checked })}
          />
          <Meta>{useHistory ? HISTORY_ON_HELP : HISTORY_OFF_HELP}</Meta>
        </>
      )}
    </Flex>
  );
}
