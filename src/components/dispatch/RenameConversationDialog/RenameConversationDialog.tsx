import { useSessionActions } from "../../../hooks/useSessionActions";
import { RenameDialog } from "../../ui/RenameDialog/RenameDialog";

interface RenameConversationDialogProps {
  /** The chat session of the conversation: its title is the conversation's title. */
  sessionId: string;
  /** The title shown when the dialog opens. */
  title: string;
  onClose: () => void;
}

/** Renames a Dispatch conversation through the chat's rename, since its title is the session's title. */
export function RenameConversationDialog({
  sessionId,
  title,
  onClose,
}: RenameConversationDialogProps) {
  const { rename } = useSessionActions();
  return (
    <RenameDialog
      title="Rename conversation"
      initialValue={title}
      onSave={(value) => {
        rename(sessionId, value);
        onClose();
      }}
      onCancel={onClose}
    />
  );
}
