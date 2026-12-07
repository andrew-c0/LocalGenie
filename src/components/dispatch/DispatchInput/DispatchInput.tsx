import { type ReactNode, useState } from "react";
import { useFileInput } from "../../../hooks/useFileInput";
import type { PendingAttachment } from "../../../utils/attachments";
import { toast } from "../../../utils/toast";
import type { ToolSwitches } from "../../ChatInput/ToolsChip/ToolsChipPanel/ToolsChipPanel";
import { FileComposer } from "../../chat/FileComposer/FileComposer";
import { DispatchToolsChip } from "./DispatchToolsChip";

interface DispatchInputProps {
  /** Why a message cannot be sent now, shown under the field. Null when it can. */
  blocker: string | null;
  /** Shown under the field when the message will wait behind another conversation. */
  queuedNote: string | null;
  /** The conversation's turn works or waits: Stop replaces Send. */
  showStop: boolean;
  /** Sends the text and the picked files. Resolves to true when it was accepted, and the field and files are then cleared. */
  onSend: (text: string, files: PendingAttachment[]) => Promise<boolean>;
  onStop?: () => void;
  /** The conversation's tool switches, for the tools popup under the field. */
  switches: ToolSwitches;
  /** More chips for the row under the field, after the tools chip (the new-conversation skills chip). */
  extraTools?: ReactNode;
  placeholder: string;
}

/**
 * The message field under a Dispatch conversation: the shared composer with the attach button and the conversation's
 * tools popup under it. Enter sends, Shift+Enter starts a line, and Stop replaces Send while the conversation works.
 */
export function DispatchInput({
  blocker,
  queuedNote,
  showStop,
  onSend,
  onStop,
  switches,
  extraTools,
  placeholder,
}: DispatchInputProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const files = useFileInput("dispatch", switches.disabled);

  const content = text.trim();
  const canSend = (content !== "" || files.pending.length > 0) && blocker === null && !sending;

  const send = async () => {
    if (!canSend) return;
    if (files.refusal !== null) {
      toast.error("The model cannot take these files", files.refusal);
      return;
    }
    setSending(true);
    try {
      if (await onSend(content, files.pending)) {
        setText("");
        files.clearPending();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <FileComposer
      value={text}
      onChange={setText}
      onSubmit={send}
      placeholder={placeholder}
      disabled={blocker !== null}
      action={
        showStop && onStop
          ? { kind: "stop", label: "Stop conversation", onStop }
          : { kind: "send", disabled: !canSend, onSend: send }
      }
      note={blocker ?? queuedNote}
      tools={
        <>
          <DispatchToolsChip switches={switches} />
          {extraTools}
        </>
      }
      files={files}
    />
  );
}
