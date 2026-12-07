import { useState } from "react";
import { useDispatchTitles } from "../../../hooks/useDispatchTitles";
import { useChatStore } from "../../../stores/chatStore";
import { useDispatchScheduleStore } from "../../../stores/dispatchScheduleStore";
import type { DispatchTask } from "../../../types";
import { statusBadgeOf } from "../../../utils/dispatchStatus";
import { rowDetailOf, scheduleDeletedOf, scheduleOf } from "../../../utils/dispatchTabs";
import { dispatchTitle } from "../../../utils/dispatchTask";
import { ConversationMenu } from "../../chat/ConversationMenu/ConversationMenu";
import { Flex } from "../../ui/Flex/Flex";
import { ItemRow } from "../../ui/ItemRow/ItemRow";
import { StatusBadge } from "../../ui/StatusBadge/StatusBadge";
import { DeletedScheduleMark } from "../DeletedScheduleMark/DeletedScheduleMark";
import { RenameConversationDialog } from "../RenameConversationDialog/RenameConversationDialog";

interface TaskRowProps {
  task: DispatchTask;
  /** The current time, for the relative time of the last message. */
  now: number;
  onOpen: () => void;
}

/**
 * One Dispatch conversation in the recent list: its title, its status and when it last had a message. A scheduled
 * conversation also names its schedule, while the schedule still exists, and is marked once it has been deleted. The
 * menu renames it; deleting stays on the conversation's own page.
 */
export function TaskRow({ task, now, onOpen }: TaskRowProps) {
  const [renaming, setRenaming] = useState(false);
  const titles = useDispatchTitles();
  const title = dispatchTitle(task, titles);
  // The session's update time moves with every message, so it is the conversation's last activity.
  const lastActivityAt = useChatStore(
    (s) => s.sessions.find((session) => session.id === task.sessionId)?.updatedAt ?? task.createdAt,
  );
  const schedules = useDispatchScheduleStore((s) => s.schedules);
  const loaded = useDispatchScheduleStore((s) => s.loaded);
  const loadError = useDispatchScheduleStore((s) => s.loadError);
  const schedule = scheduleOf(task.scheduleId, schedules);
  const scheduleDeleted = scheduleDeletedOf(task, schedules, { loaded, loadError });
  const badge = statusBadgeOf(task.status);

  return (
    <>
      <ItemRow
        title={title}
        detail={rowDetailOf(task, schedule, lastActivityAt, now, scheduleDeleted)}
        badge={<StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>}
        onOpen={onOpen}
        trailing={
          <Flex align="center" gap="xs">
            {scheduleDeleted && <DeletedScheduleMark />}
            <ConversationMenu title={title} onRename={() => setRenaming(true)} />
          </Flex>
        }
      />
      {renaming && (
        <RenameConversationDialog
          sessionId={task.sessionId}
          title={title}
          onClose={() => setRenaming(false)}
        />
      )}
    </>
  );
}
