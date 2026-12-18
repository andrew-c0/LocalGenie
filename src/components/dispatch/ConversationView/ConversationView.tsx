import { useConversationMessages } from "../../../hooks/useConversationMessages";
import { useOverlayPanel } from "../../../hooks/useOverlayPanel";
import { useSessionMessages } from "../../../hooks/useSessionMessages";
import { useTurnAvailability } from "../../../hooks/useTurnAvailability";
import { useChatStore } from "../../../stores/chatStore";
import { useToolJobStore } from "../../../stores/toolJobStore";
import type { DispatchTask } from "../../../types";
import { messagesNote } from "../../../utils/chatSubmit";
import { toolCallsLabel } from "../../../utils/conversationActivity";
import { isBusy } from "../../../utils/dispatchTask";
import { streamBelongsTo, summaryBelongsTo } from "../../../utils/streamOwner";
import { ConversationMessagesState } from "../../chat/ConversationMessagesState/ConversationMessagesState";
import MessageList from "../../chat/MessageList/MessageList";
import { OverlayBar } from "../../ui/OverlayBar/OverlayBar";
import { OverlayPanel } from "../../ui/OverlayPanel/OverlayPanel";
import { Secondary } from "../../ui/Typography/Typography";
import { AttachedSkillsChip } from "../AttachedSkillsChip/AttachedSkillsChip";
import { ConversationActivity } from "../ConversationActivity/ConversationActivity";
import { DispatchContextButton } from "../DispatchContextButton/DispatchContextButton";
import { DispatchHeaderActions } from "../DispatchHeaderActions/DispatchHeaderActions";
import { DispatchInput } from "../DispatchInput/DispatchInput";
import { useToolActivity } from "../ToolActivityPanel/useToolActivity";
import "./ConversationView.css";
import { useConversationActions } from "./useConversationActions";
import { useSessionToolSwitches } from "./useSessionToolSwitches";

interface ConversationViewProps {
  task: DispatchTask;
}

/**
 * One Dispatch conversation, laid out as the chat is: its header actions in the breadcrumbs, the notices in the
 * column, the transcript (read-only, the chat's own rendering) and the message box at the bottom. The plan and the
 * tool calls open over the transcript from a bar above the box, so nothing below them moves.
 */
export function ConversationView({ task }: ConversationViewProps) {
  const messageLoad = useConversationMessages(task.sessionId);
  const messages = useSessionMessages(task.sessionId);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const compacting = useChatStore((s) => s.compacting);
  const activeStream = useChatStore((s) => s.activeStream);
  const compactingSessionId = useChatStore((s) => s.compactingSessionId);
  const { blocker: turnBlocker, queuedNote } = useTurnAvailability(task.id);
  // The message box waits for the conversation's messages too: a send writes onto them.
  const blocker = messagesNote(messageLoad.status) ?? turnBlocker;
  const actions = useConversationActions(task.id);
  const switches = useSessionToolSwitches(task.sessionId);
  const toolActivity = useToolActivity(messages);
  const toolPhase = useToolJobStore((s) => s.phases[task.sessionId]);
  const runningCall = useToolJobStore((s) => s.running[task.sessionId]);
  const activityPanel = useOverlayPanel(false);
  const interrupted = task.status === "interrupted";

  return (
    <>
      <DispatchHeaderActions task={task} actions={actions} />

      {interrupted && (
        <div className="conversation-canvas__dock">
          <div className="conversation-canvas__column conversation-view__notices">
            <Secondary>
              LocalGenie closed while this conversation was working. Continue picks it up from the
              messages so far.
            </Secondary>
          </div>
        </div>
      )}

      <div className="conversation-view__body">
        {messageLoad.status === "loaded" ? (
          <MessageList
            viewKey={task.sessionId}
            messages={messages}
            isStreaming={isStreaming}
            compacting={compacting}
            replyOwned={streamBelongsTo(activeStream, task.sessionId)}
            summaryOwned={summaryBelongsTo(compactingSessionId, task.sessionId)}
            toolPhase={toolPhase}
            runningCall={runningCall}
            readOnly
            inDispatch
            quickReplies={{ canAnswer: blocker === null, onAnswer: actions.send }}
            className="conversation-canvas__transcript"
          />
        ) : (
          <ConversationMessagesState load={messageLoad} />
        )}
        {activityPanel.open && (
          <div className="conversation-view__overlay conversation-canvas__dock">
            <div className="conversation-canvas__column conversation-view__overlay-column">
              <div className="conversation-view__overlay-frame">
                <OverlayPanel
                  id={activityPanel.panelId}
                  label="Plan and notes and tool calls"
                  onClose={activityPanel.close}
                >
                  <ConversationActivity
                    notes={task.notes}
                    entries={toolActivity}
                    onShown={activityPanel.close}
                  />
                </OverlayPanel>
              </div>
            </div>
          </div>
        )}
      </div>

      <DispatchInput
        blocker={blocker}
        queuedNote={queuedNote}
        showStop={isBusy(task.status)}
        onSend={actions.send}
        onStop={actions.stop}
        switches={switches}
        above={
          <OverlayBar
            ref={activityPanel.headerRef}
            open={activityPanel.open}
            label="Plan and notes"
            summary={toolCallsLabel(toolActivity.length)}
            panelId={activityPanel.panelId}
            disabled={false}
            onToggle={activityPanel.toggle}
          />
        }
        extraTools={<AttachedSkillsChip skills={task.skills} />}
        context={<DispatchContextButton task={task} />}
        placeholder="Message Dispatch… (Shift+Enter for new line)"
      />
    </>
  );
}
