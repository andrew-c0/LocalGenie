import { Button, Toolbar, ToolbarButton } from "@fluentui/react-components";
import { ArrowClockwiseRegular, MoreHorizontalRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useDispatchTitles } from "../../../hooks/useDispatchTitles";
import { useNow } from "../../../hooks/useNow";
import { useSessionActions } from "../../../hooks/useSessionActions";
import { useChatStore } from "../../../stores/chatStore";
import type { DispatchTask } from "../../../types";
import { conversationActionsOf } from "../../../utils/dispatchStatus";
import { dispatchTitle, isWorking } from "../../../utils/dispatchTask";
import { elapsedMsOf, formatElapsed } from "../../../utils/dispatchTime";
import { DeleteConversationDialog } from "../../chat/DeleteConversationDialog/DeleteConversationDialog";
import { BreadcrumbActions } from "../../ui/Breadcrumbs/BreadcrumbActions";
import { ConversationMenu } from "../../ui/ConversationMenu/ConversationMenu";
import { StatusIcon } from "../../ui/StatusIcon/StatusIcon";
import { Meta } from "../../ui/Typography/Typography";
import type { ConversationActionHandlers } from "../ConversationView/useConversationActions";
import { RenameConversationDialog } from "../RenameConversationDialog/RenameConversationDialog";

interface DispatchHeaderActionsProps {
  task: DispatchTask;
  actions: ConversationActionHandlers;
}

/**
 * The open conversation's controls, at the end of the breadcrumb row as the chat's are: its status icon and, while
 * its turn works, the time it has run; Continue when it stopped; the conversation menu with Rename, Pin or Unpin, and
 * Delete when it is not busy. The context sits in the composer. The dialogs sit outside the portal, since it portals itself.
 */
export function DispatchHeaderActions({ task, actions }: DispatchHeaderActionsProps) {
  const now = useNow(isWorking(task.status));
  const titles = useDispatchTitles();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const sessionActions = useSessionActions();
  const pinned = useChatStore(
    (s) => s.sessions.find((session) => session.id === task.sessionId)?.pinned ?? false,
  );
  const offered = conversationActionsOf(task.status);
  const elapsedMs = isWorking(task.status) ? elapsedMsOf(task, now) : null;
  const title = dispatchTitle(task, titles);
  const actionBusy = actions.pendingAction !== null;
  const canDelete = offered.includes("delete");

  return (
    <>
      <BreadcrumbActions>
        <StatusIcon status={task.status} />
        {elapsedMs !== null && <Meta>{`Elapsed ${formatElapsed(elapsedMs)}`}</Meta>}
        {offered.includes("continue") && (
          <Button
            size="small"
            appearance="secondary"
            icon={<ArrowClockwiseRegular />}
            disabled={actionBusy}
            onClick={actions.continue}
          >
            Continue
          </Button>
        )}
        <Toolbar aria-label="Conversation actions">
          <ConversationMenu
            title={title}
            pinned={pinned}
            onRename={() => setRenaming(true)}
            onTogglePin={() => sessionActions.togglePin(task.sessionId, !pinned)}
            onDelete={canDelete ? () => setConfirmingDelete(true) : undefined}
            trigger={
              <ToolbarButton
                icon={<MoreHorizontalRegular />}
                title="More conversation actions"
                aria-label="More conversation actions"
                disabled={actionBusy}
              />
            }
          />
        </Toolbar>
      </BreadcrumbActions>
      {renaming && (
        <RenameConversationDialog
          sessionId={task.sessionId}
          title={title}
          onClose={() => setRenaming(false)}
        />
      )}
      {confirmingDelete && (
        <DeleteConversationDialog
          title={title}
          onConfirm={() => {
            setConfirmingDelete(false);
            actions.remove();
          }}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </>
  );
}
