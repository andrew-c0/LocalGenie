import { type ReactNode, useState } from "react";
import { useFileInput } from "../../../hooks/useFileInput";
import type { PendingAttachment } from "../../../utils/attachments";
import { toast } from "../../../utils/toast";
import type { ToolSwitches } from "../../ChatInput/ToolsChip/ToolsChipPanel/ToolsChipPanel";
import { FileComposer } from "../../chat/FileComposer/FileComposer";
import { DispatchToolsChip } from "./DispatchToolsChip";

interface DispatchInputProps {
  /** Why a message cannot be sent now, shown in the Send tooltip. Null when it can. */
  blocker: string | null;
  /** Shown in the Send tooltip when the message will wait behind another conversation. */
  queuedNote: string | null;
  /** The conversation's turn works or waits: Stop replaces Send. */
  showStop: boolean;
  /** Sends the text and the picked files. Resolves to true when it was accepted, and the field and files are then cleared. */
  onSend: (text: string, files: PendingAttachment[]) => Promise<boolean>;
  onStop?: () => void;
  /** The conversation's tool switches, for the tools popup in the controls row. */
  switches: ToolSwitches;
  /** More buttons for the controls row, after the tools: the skills. */
  extraTools?: ReactNode;
  /** The conversation's context button, after the other controls. Left out on the new-conversation landing. */
  context?: ReactNode;
  /** Directly above the box: the conversation's activity bar. */
  above?: ReactNode;
  placeholder: string;
}

/**
 * The message box under a Dispatch conversation: the shared composer with the attach button, and the conversation's
 * tools, skills and context in its controls row. Enter sends, Shift+Enter starts a line, and Stop replaces Send while
 * the conversation works.
 */
export function DispatchInput({
  blocker,
  queuedNote,
  showStop,
  onSend,
  onStop,
  switches,
  extraTools,
  context,
  above,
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
      // Typing and attaching stay on while blocked, as in the chat: only Send waits, and the note says why.
      disabled={false}
      action={
        showStop && onStop
          ? { kind: "stop", label: "Stop conversation", onStop }
          : { kind: "send", disabled: !canSend, onSend: send }
      }
      note={blocker ?? queuedNote}
      above={above}
      controls={
        <>
          <DispatchToolsChip switches={switches} />
          {extraTools}
          {context}
        </>
      }
      files={files}
    />
  );
}
