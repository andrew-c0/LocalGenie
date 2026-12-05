import type { ReactNode } from "react";
import type { FileInput } from "../../../hooks/useFileInput";
import { type ComposerAction, MessageComposer } from "../../ui/MessageComposer/MessageComposer";
import { AttachMenu } from "../AttachMenu/AttachMenu";
import { AttachmentList } from "../AttachmentList/AttachmentList";
import "./FileComposer.css";

interface FileComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  /** Turns the field and the attach button off. */
  disabled: boolean;
  action: ComposerAction;
  /** A line under the field: why the message cannot be sent, or that it waits. */
  note: string | null;
  /** The row under the field: the conversation's tools chip. */
  tools: ReactNode;
  /** The message's files and the attach menu (see `useFileInput`). */
  files: FileInput;
}

/**
 * The message field of a chat or a Dispatch conversation: the picked files above it, and the attach button before it.
 * The owner decides what sending does; this renders the files and the field.
 */
export function FileComposer({
  value,
  onChange,
  onSubmit,
  placeholder,
  disabled,
  action,
  note,
  tools,
  files,
}: FileComposerProps) {
  return (
    <div className="conversation-canvas__composer">
      {files.pending.length > 0 && (
        <div className="file-composer__attachments">
          <AttachmentList attachments={files.pending} onRemove={files.removePending} />
        </div>
      )}
      <MessageComposer
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
        placeholder={placeholder}
        disabled={disabled}
        leading={
          <AttachMenu kinds={files.attachKinds} disabled={disabled} onAttach={files.attach} />
        }
        action={action}
        note={note}
        tools={tools}
      />
    </div>
  );
}
