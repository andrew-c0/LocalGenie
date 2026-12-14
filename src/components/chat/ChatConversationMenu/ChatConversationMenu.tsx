import { useState } from "react";
import { useSessionActions } from "../../../hooks/useSessionActions";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { ConversationMenu } from "../../ui/ConversationMenu/ConversationMenu";
import { RenameDrawer } from "../../ui/RenameDrawer/RenameDrawer";
import { DeleteConversationDialog } from "../DeleteConversationDialog/DeleteConversationDialog";

interface ChatConversationMenuProps {
  entry: ConversationEntry;
}

/**
 * The menu of one chat in a list or card: rename (a drawer), pin or unpin, and delete (after a confirmation). The
 * drawer and the dialog open from here and close with their own choice.
 */
export function ChatConversationMenu({ entry }: ChatConversationMenuProps) {
  const actions = useSessionActions();
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <ConversationMenu
        title={entry.title}
        pinned={entry.pinned}
        onRename={() => setRenaming(true)}
        onTogglePin={() => actions.togglePin(entry.id, !entry.pinned)}
        onDelete={() => setDeleting(true)}
      />

      {renaming && (
        <RenameDrawer
          title="Rename conversation"
          initialValue={entry.title}
          onSave={(title) => {
            actions.rename(entry.id, title);
            setRenaming(false);
          }}
          onCancel={() => setRenaming(false)}
        />
      )}

      {deleting && (
        <DeleteConversationDialog
          title={entry.title}
          onConfirm={() => {
            actions.remove(entry.id);
            setDeleting(false);
          }}
          onCancel={() => setDeleting(false)}
        />
      )}
    </>
  );
}
