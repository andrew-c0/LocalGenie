import { useState } from "react";
import { useDispatchTitles } from "../../../hooks/useDispatchTitles";
import { useChatStore } from "../../../stores/chatStore";
import type { DispatchTask } from "../../../types";
import { statusBadgeOf } from "../../../utils/dispatchStatus";
import { dispatchTitle } from "../../../utils/dispatchTask";
import { ageLabel } from "../../../utils/dispatchTime";
import { ConversationMenu } from "../../chat/ConversationMenu/ConversationMenu";
import { ItemRow } from "../../ui/ItemRow/ItemRow";
import { StatusBadge } from "../../ui/StatusBadge/StatusBadge";
import { RenameConversationDialog } from "../RenameConversationDialog/RenameConversationDialog";

interface TaskRowProps {
  task: DispatchTask;
  /** The current time, for the relative time of the last message. */
  now: number;
  onOpen: () => void;
}

/**
 * One Dispatch conversation in the recent list: its title, its status and when it last had a message. The menu
 * renames it; deleting stays on the conversation's own page.
 */
export function TaskRow({ task, now, onOpen }: TaskRowProps) {
  const [renaming, setRenaming] = useState(false);
  const titles = useDispatchTitles();
  const title = dispatchTitle(task, titles);
  // The session's update time moves with every message, so it is the conversation's last activity.
  const lastActivityAt = useChatStore(
    (s) => s.sessions.find((session) => session.id === task.sessionId)?.updatedAt ?? task.createdAt,
  );
  const badge = statusBadgeOf(task.status);

  return (
    <>
      <ItemRow
        title={title}
        detail={ageLabel(lastActivityAt, now)}
        badge={<StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>}
        onOpen={onOpen}
        trailing={<ConversationMenu title={title} onRename={() => setRenaming(true)} />}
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
