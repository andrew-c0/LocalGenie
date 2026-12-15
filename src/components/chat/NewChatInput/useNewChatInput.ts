import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCliLock } from "../../../hooks/useCliLock";
import { type FileInput, useFileInput } from "../../../hooks/useFileInput";
import { submitPrompt, userPrompt } from "../../../services/chatSend";
import { useChatStore } from "../../../stores/chatStore";
import { useDispatchStore } from "../../../stores/dispatchStore";
import { useModelStore } from "../../../stores/modelStore";
import { useToolStore } from "../../../stores/toolStore";
import { canSubmitChat, newChatNote, newChatPlaceholder } from "../../../utils/chatSubmit";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import type { ToolSwitches } from "../../ChatInput/ToolsChip/ToolsChipPanel/ToolsChipPanel";

/** What the chat landing's message field reads and does. */
export interface NewChatInputState {
  text: string;
  setText: (text: string) => void;
  files: FileInput;
  /** The tools switched off before the chat exists, for the tools popup. */
  toolSwitches: ToolSwitches;
  /** Opens a new chat with the text and files, and sends them there. */
  send: () => void;
  canSend: boolean;
  /** The field is off while a reply or a Dispatch turn holds the model. */
  locked: boolean;
  placeholder: string;
  /** The CLI reason, the stopped server, or that another conversation uses the model: the Send tooltip. Null otherwise. */
  note: string | null;
}

/**
 * The message field on the chat landing. Sending the first message opens a new chat with it: the chat is created,
 * the message is sent there, and the page moves to the conversation once the send is accepted.
 */
export function useNewChatInput(): NewChatInputState {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [switchedOff, setSwitchedOff] = useState<string[]>([]);
  const files = useFileInput("chat", switchedOff);
  const setChatToolEnabled = useToolStore((s) => s.setChatToolEnabled);
  const cliLock = useCliLock();
  const serverRunning = useModelStore((s) => s.serverStatus.running);
  const busy = useChatStore((s) => s.isStreaming || s.compacting);
  const dispatchRunning = useDispatchStore((s) => s.runningTaskId !== null);
  const createSession = useChatStore((s) => s.createSession);

  const submitReady = canSubmitChat({ busy, dispatchRunning, cliLock, serverRunning });
  const content = text.trim();
  const canSend = (content !== "" || files.pending.length > 0) && submitReady;

  const send = () => {
    if (!canSend) return;
    const sessionId = createSession();
    const attachments = files.pending;
    // The draft's choice goes to the chat before its first message is sent.
    for (const toolName of switchedOff) setChatToolEnabled(sessionId, toolName, false);
    submitPrompt(sessionId, userPrompt(content, attachments), attachments, () => {
      setText("");
      files.clearPending();
      navigate(`/chat/${sessionId}`);
    }).catch((err: unknown) => toast.error("Could not send the message", errorMessage(err)));
  };

  return {
    text,
    setText,
    files,
    toolSwitches: {
      sessionId: null,
      disabled: switchedOff,
      onToggle: (toolName, enabled) =>
        setSwitchedOff((current) => {
          const others = current.filter((name) => name !== toolName);
          return enabled ? others : [...others, toolName];
        }),
    },
    send,
    canSend,
    locked: busy || dispatchRunning,
    placeholder: newChatPlaceholder(cliLock),
    note: newChatNote({ busy, dispatchRunning, cliLock, serverRunning }),
  };
}
