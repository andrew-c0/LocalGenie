import { useChatSend } from "../../hooks/useChatSend";
import { FileComposer } from "../chat/FileComposer/FileComposer";
import { ChatToolsChip } from "./ToolsChip/ChatToolsChip";

/**
 * The line under the field while the model is busy. A Dispatch turn names itself; a reply or summary of another
 * chat is named too, so the locked field says why it cannot send.
 */
function busyNoteFor(dispatchRunning: boolean, otherChatBusy: boolean): string | null {
  if (dispatchRunning) return "Dispatch is using the model";
  return otherChatBusy ? "Another chat is using the model." : null;
}

/** The message field's placeholder: what to type, or why nothing can be typed yet. */
function placeholderFor(cliLock: string | null, serverRunning: boolean): string {
  if (cliLock !== null) return "Install the GenieX CLI to chat";
  return serverRunning
    ? "Type a message… (Shift+Enter for new line)"
    : "Start the GenieX server to chat";
}

/** The chat's message field. The send, stop and retry logic is in `useChatSend`; this renders it. */
export default function ChatInput() {
  const chat = useChatSend();
  const stopLabel = chat.ownsSummary ? "Stop summarising" : "Stop generation";
  const note = chat.cliLock ?? busyNoteFor(chat.dispatchRunning, chat.busy && !chat.showStop);

  return (
    <FileComposer
      value={chat.text}
      onChange={chat.setText}
      onSubmit={chat.send}
      placeholder={placeholderFor(chat.cliLock, chat.serverRunning)}
      disabled={chat.locked}
      action={
        chat.showStop
          ? { kind: "stop", label: stopLabel, onStop: chat.stop }
          : { kind: "send", disabled: !chat.canSend, onSend: chat.send }
      }
      note={note}
      tools={chat.activeSessionId ? <ChatToolsChip sessionId={chat.activeSessionId} /> : null}
      files={chat.files}
    />
  );
}
