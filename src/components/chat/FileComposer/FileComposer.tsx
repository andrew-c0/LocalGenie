import type { ReactNode } from "react";
import type { FileInput } from "../../../hooks/useFileInput";
import { type ComposerAction, MessageComposer } from "../../ui/MessageComposer/MessageComposer";
import { AttachMenu } from "../AttachMenu/AttachMenu";
import { AttachmentChips } from "../AttachmentChips/AttachmentChips";
import "./FileComposer.css";

interface FileComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  /** Turns the field and the attach button off. */
  disabled: boolean;
  action: ComposerAction;
  /** Why the message cannot be sent, or that it waits. Shown in the tooltip of Send or Stop. */
  note: string | null;
  /** Directly above the box: the Dispatch activity bar. */
  above?: ReactNode;
  /** The box's last row, on the left: the tools, skills and context buttons. */
  controls: ReactNode;
  /** The message's files and the attach menu (see `useFileInput`). */
  files: FileInput;
}

/**
 * The message box of a chat or a Dispatch conversation, in the conversation's column. The attach button is left out
 * when the model takes no files; the picked files sit in the box's first row. The owner decides what sending does;
 * this renders the files and the box.
 */
export function FileComposer({
  value,
  onChange,
  onSubmit,
  placeholder,
  disabled,
  action,
  note,
  above,
  controls,
  files,
}: FileComposerProps) {
  const canAttach = files.attachKinds.length > 0;
  return (
    <div className="conversation-canvas__dock">
      <div className="file-composer conversation-canvas__column">
        <MessageComposer
          value={value}
          onChange={onChange}
          onSubmit={onSubmit}
          placeholder={placeholder}
          disabled={disabled}
          above={above}
          note={note}
          attach={
            canAttach ? (
              <AttachMenu kinds={files.attachKinds} disabled={disabled} onAttach={files.attach} />
            ) : undefined
          }
          attachments={
            files.pending.length > 0 ? (
              <AttachmentChips files={files.pending} onRemove={files.removePending} />
            ) : undefined
          }
          action={action}
          controls={controls}
        />
      </div>
    </div>
  );
}
