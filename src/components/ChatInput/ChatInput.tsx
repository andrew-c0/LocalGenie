import {
  Button,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
} from "@fluentui/react-components";
import { AttachRegular } from "@fluentui/react-icons";
import { useChatSend } from "../../hooks/useChatSend";
import type { AttachmentKind } from "../../types";
import { attachmentGate, attachmentKindLabel } from "../../utils/attachments";
import { AttachmentList, KIND_ICON } from "../chat/AttachmentList/AttachmentList";
import { MessageComposer } from "../ui/MessageComposer/MessageComposer";
import { ChatToolsChip } from "./ToolsChip/ChatToolsChip";
import "./ChatInput.css";

/** Attach menu entries, in menu order. */
const ATTACH_KINDS: AttachmentKind[] = ["image", "audio", "text"];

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
  const placeholder = placeholderFor(chat.cliLock, chat.serverRunning);

  /** Kinds the active model cannot take are left out, not shown disabled. */
  const attachMenu = (
    <Menu positioning="above-start">
      <MenuTrigger disableButtonEnhancement>
        <Button
          type="button"
          appearance="secondary"
          className="message-composer__button"
          disabled={chat.locked}
          title="Attach a file"
          aria-label="Attach a file"
        >
          <AttachRegular />
        </Button>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {ATTACH_KINDS.filter((kind) => attachmentGate(kind, chat.modelEntries).allowed).map(
            (kind) => {
              const Icon = KIND_ICON[kind];
              return (
                <MenuItem
                  key={kind}
                  icon={<Icon className={`attachment-kind--${kind}`} />}
                  onClick={() => chat.attach(kind)}
                >
                  {attachmentKindLabel(kind)}
                </MenuItem>
              );
            },
          )}
        </MenuList>
      </MenuPopover>
    </Menu>
  );

  return (
    <div className="conversation-canvas__composer">
      {chat.pending.length > 0 && (
        <div className="chat-input__attachments">
          <AttachmentList attachments={chat.pending} onRemove={chat.removePending} />
        </div>
      )}
      <MessageComposer
        value={chat.text}
        onChange={chat.setText}
        onSubmit={chat.send}
        placeholder={placeholder}
        disabled={chat.locked}
        leading={attachMenu}
        action={
          chat.showStop
            ? { kind: "stop", label: stopLabel, onStop: chat.stop }
            : { kind: "send", disabled: !chat.canSend, onSend: chat.send }
        }
        note={note}
        tools={chat.activeSessionId ? <ChatToolsChip sessionId={chat.activeSessionId} /> : null}
      />
    </div>
  );
}
