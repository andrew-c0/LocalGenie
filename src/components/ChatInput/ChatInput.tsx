import { useChatSend } from "../../hooks/useChatSend";
import { chatBusyNote, chatPlaceholder } from "../../utils/chatSubmit";
import { ChatContextButton } from "../chat/ChatContextButton/ChatContextButton";
import { FileComposer } from "../chat/FileComposer/FileComposer";
import { ChatToolsChip } from "./ToolsChip/ChatToolsChip";

/** The chat's message field. The send, stop and retry logic is in `useChatSend`; this renders it. */
export default function ChatInput() {
  const chat = useChatSend();
  const stopLabel = chat.ownsSummary ? "Stop summarising" : "Stop generation";
  const note =
    chat.cliLock ??
    chat.loadNote ??
    chatBusyNote(chat.dispatchRunning, chat.busy && !chat.showStop);

  return (
    <FileComposer
      value={chat.text}
      onChange={chat.setText}
      onSubmit={chat.send}
      placeholder={chatPlaceholder(chat.cliLock, chat.serverRunning)}
      disabled={chat.locked}
      action={
        chat.showStop
          ? { kind: "stop", label: stopLabel, onStop: chat.stop }
          : { kind: "send", disabled: !chat.canSend, onSend: chat.send }
      }
      note={note}
      controls={
        chat.activeSessionId ? (
          <>
            <ChatToolsChip switches={chat.toolSwitches} />
            <ChatContextButton sessionId={chat.activeSessionId} />
          </>
        ) : null
      }
      files={chat.files}
    />
  );
}
