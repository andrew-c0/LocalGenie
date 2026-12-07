import { Button, Toolbar, ToolbarButton } from "@fluentui/react-components";
import { ArrowClockwiseRegular, MoreHorizontalRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useDispatchTitles } from "../../../hooks/useDispatchTitles";
import { useNow } from "../../../hooks/useNow";
import type { DispatchTask } from "../../../types";
import { conversationActionsOf, statusBadgeOf } from "../../../utils/dispatchStatus";
import { dispatchTitle, isWorking } from "../../../utils/dispatchTask";
import { elapsedMsOf, formatElapsed } from "../../../utils/dispatchTime";
import { ConversationMenu } from "../../chat/ConversationMenu/ConversationMenu";
import { DeleteConversationDialog } from "../../chat/DeleteConversationDialog/DeleteConversationDialog";
import { BreadcrumbActions } from "../../ui/Breadcrumbs/BreadcrumbActions";
import { StatusBadge } from "../../ui/StatusBadge/StatusBadge";
import { Meta } from "../../ui/Typography/Typography";
import type { ConversationActionHandlers } from "../ConversationView/useConversationActions";
import { DispatchContextMeter } from "../DispatchContextMeter/DispatchContextMeter";
import { RenameConversationDialog } from "../RenameConversationDialog/RenameConversationDialog";

interface DispatchHeaderActionsProps {
  task: DispatchTask;
  actions: ConversationActionHandlers;
}

/**
 * The open conversation's controls, at the end of the breadcrumb row as the chat's are: its status and, while
 * its turn works, the time it has run; Continue when it stopped; the conversation menu with Rename, and Delete
 * when it is not busy. The dialogs sit outside the portal, since it portals itself.
 */
export function DispatchHeaderActions({ task, actions }: DispatchHeaderActionsProps) {
  const now = useNow(isWorking(task.status));
  const titles = useDispatchTitles();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const offered = conversationActionsOf(task.status);
  const badge = statusBadgeOf(task.status);
  const elapsedMs = isWorking(task.status) ? elapsedMsOf(task, now) : null;
  const title = dispatchTitle(task, titles);
  const actionBusy = actions.pendingAction !== null;
  const canDelete = offered.includes("delete");

  return (
    <>
      <BreadcrumbActions>
        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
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
        <DispatchContextMeter task={task} />
        <Toolbar aria-label="Conversation actions">
          <ConversationMenu
            title={title}
            onRename={() => setRenaming(true)}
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
