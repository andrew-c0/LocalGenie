import { CounterBadge, Toolbar, ToolbarButton } from "@fluentui/react-components";
import { MoreHorizontalRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useSessionActions } from "../../../hooks/useSessionActions";
import type { ChatSession } from "../../../types";
import { overrideCount } from "../../../utils/chatOverrides";
import { BreadcrumbActions } from "../../ui/Breadcrumbs/BreadcrumbActions";
import { ConversationMenu } from "../../ui/ConversationMenu/ConversationMenu";
import { RenameDrawer } from "../../ui/RenameDrawer/RenameDrawer";
import { ChatSettingsDrawer } from "../ChatSettingsDrawer/ChatSettingsDrawer";
import { DeleteConversationDialog } from "../DeleteConversationDialog/DeleteConversationDialog";
import "./ChatHeaderActions.css";

/** The conversation fields the header reads. */
export type ChatHeaderSession = Pick<ChatSession, "id" | "title" | "pinned" | "settingsOverrides">;

interface ChatHeaderActionsProps {
  session: ChatHeaderSession;
}

/**
 * The open conversation's controls, shown at the end of the breadcrumb row: rename, chat settings and the conversation
 * menu. The context and Compact now sit in the composer. The dialogs and the settings drawer sit outside the portal,
 * since they portal themselves and keep their state here.
 */
export function ChatHeaderActions({ session }: ChatHeaderActionsProps) {
  const actions = useSessionActions();
  const [renaming, setRenaming] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const customCount = overrideCount(session.settingsOverrides);
  const settingsLabel = customCount > 0 ? `Chat settings (${customCount} custom)` : "Chat settings";

  return (
    <>
      <BreadcrumbActions>
        <div className="chat-header-actions">
          <Toolbar aria-label="Conversation actions">
            <ConversationMenu
              title={session.title}
              pinned={session.pinned}
              onRename={() => setRenaming(true)}
              settings={{ label: settingsLabel, onOpen: () => setSettingsOpen(true) }}
              onTogglePin={() => actions.togglePin(session.id, !session.pinned)}
              onDelete={() => setConfirmingDelete(true)}
              trigger={
                <ToolbarButton
                  icon={
                    <span className="chat-header-actions__menu-icon">
                      <MoreHorizontalRegular />
                      {customCount > 0 && (
                        <span className="chat-header-actions__count">
                          <CounterBadge count={customCount} size="tiny" color="brand" />
                        </span>
                      )}
                    </span>
                  }
                  title="More conversation actions"
                  aria-label="More conversation actions"
                />
              }
            />
          </Toolbar>
        </div>
      </BreadcrumbActions>
      {settingsOpen && (
        <ChatSettingsDrawer sessionId={session.id} onClose={() => setSettingsOpen(false)} />
      )}
      {renaming && (
        <RenameDrawer
          title="Rename conversation"
          initialValue={session.title}
          onSave={(title) => {
            actions.rename(session.id, title);
            setRenaming(false);
          }}
          onCancel={() => setRenaming(false)}
        />
      )}
      {confirmingDelete && (
        <DeleteConversationDialog
          title={session.title}
          onConfirm={() => {
            setConfirmingDelete(false);
            actions.remove(session.id);
          }}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </>
  );
}
