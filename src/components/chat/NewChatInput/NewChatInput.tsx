import { ChatToolsChip } from "../../ChatInput/ToolsChip/ChatToolsChip";
import { FileComposer } from "../FileComposer/FileComposer";
import { useNewChatInput } from "./useNewChatInput";

/**
 * The message box at the foot of the chat landing: the same box as a conversation's, without the context button
 * (there is nothing to count yet). The tools can be chosen before sending, which starts the chat.
 */
export function NewChatInput() {
  const chat = useNewChatInput();
  return (
    <FileComposer
      value={chat.text}
      onChange={chat.setText}
      onSubmit={chat.send}
      placeholder={chat.placeholder}
      disabled={chat.locked}
      action={{ kind: "send", disabled: !chat.canSend, onSend: chat.send }}
      note={chat.note}
      controls={<ChatToolsChip switches={chat.toolSwitches} />}
      files={chat.files}
    />
  );
}
