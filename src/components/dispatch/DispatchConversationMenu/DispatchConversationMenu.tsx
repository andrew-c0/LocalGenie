import { useState } from "react";
import { useSessionActions } from "../../../hooks/useSessionActions";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { ConversationMenu } from "../../ui/ConversationMenu/ConversationMenu";
import { RenameConversationDialog } from "../RenameConversationDialog/RenameConversationDialog";

interface DispatchConversationMenuProps {
  entry: ConversationEntry;
}

/**
 * The menu of one Dispatch conversation in a list or row: rename and pin. Deleting stays on the conversation's own page.
 */
export function DispatchConversationMenu({ entry }: DispatchConversationMenuProps) {
  const actions = useSessionActions();
  const [renaming, setRenaming] = useState(false);

  return (
    <>
      <ConversationMenu
        title={entry.title}
        pinned={entry.pinned}
        onRename={() => setRenaming(true)}
        onTogglePin={() => actions.togglePin(entry.sessionId, !entry.pinned)}
      />
      {renaming && (
        <RenameConversationDialog
          sessionId={entry.sessionId}
          title={entry.title}
          onClose={() => setRenaming(false)}
        />
      )}
    </>
  );
}
