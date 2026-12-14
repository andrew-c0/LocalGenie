import { Caption1, Spinner } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { useFollowBottom } from "../../../hooks/useFollowBottom";
import type { RunningToolCall } from "../../../stores/toolJobStore";
import type { Message } from "../../../types";
import { coveredMessageIds } from "../../../utils/compaction";
import { userReplyAfter } from "../../../utils/quickReplies";
import { streamingStatusLabel } from "../../../utils/streamingStatus";
import { isSystemEvent } from "../../../utils/systemEvents";
import { groupToolRuns } from "../../../utils/toolRuns";
import QuickReplies from "../../dispatch/QuickReplies/QuickReplies";
import MessageBubble from "../../MessageBubble/MessageBubble";
import SystemEventLine from "../../SystemEventLine/SystemEventLine";
import ToolRunBlock from "../../ToolRun/ToolRunBlock/ToolRunBlock";
import "./MessageList.css";

/** How a transcript answers the questions the model asked (Dispatch quick replies). Absent: the buttons show off. */
export interface QuickReplyAnswers {
  /** The conversation can take an answer now. */
  canAnswer: boolean;
  /** Sends the answer through the conversation's send path. Resolves to true when it was accepted. */
  onAnswer: (text: string) => Promise<boolean>;
}

export interface MessageListProps {
  /** Names the view. A new value (another conversation or task) starts at the newest message. */
  viewKey: string;
  messages: Message[];
  /** A reply is streaming in any conversation. It locks the message field and the message actions. */
  isStreaming: boolean;
  /** A summary is being written in any conversation. */
  compacting?: boolean;
  /** The streaming reply is this conversation's. Only then the status line reads the stream. */
  replyOwned: boolean;
  /** The running summary is this conversation's. Only then the status line reads the summary. */
  summaryOwned: boolean;
  /** The phase of a media or other tool job this conversation waits on (see the tool job store). Shown in place of the stream status, unless the tool-run card shows it. */
  toolPhase?: string;
  /** The tool call this conversation runs now. Its row shows in the last tool-run card, which then carries the phase. */
  runningCall?: RunningToolCall;
  /** No retry or delete on the messages (a Dispatch task's transcript). */
  readOnly?: boolean;
  /** The messages are a Dispatch conversation's transcript. */
  inDispatch?: boolean;
  quickReplies?: QuickReplyAnswers;
  /** Class of the scrolling container. The parent sizes and scrolls it. */
  className?: string;
}

/**
 * The messages of one conversation or task, in order, with the status line while a reply or summary runs.
 * System lines and tool calls are drawn as lines, the rest as bubbles. The view follows new messages while
 * the user is at the bottom. Shared by the chat and the Dispatch task transcript.
 */
export default function MessageList({
  viewKey,
  messages,
  isStreaming,
  compacting = false,
  replyOwned,
  summaryOwned,
  toolPhase,
  runningCall,
  readOnly = false,
  inDispatch = false,
  quickReplies,
  className,
}: MessageListProps) {
  const last = messages[messages.length - 1];
  const lastLength = last?.content.length ?? 0;
  // Reply text grows in place while streaming, so the last message's length is also a trigger.
  const { bottomRef, onScroll } = useFollowBottom(
    viewKey,
    [messages.length, lastLength, isStreaming, compacting],
    last?.role === "user",
  );

  // The status line reads the reply and the summary of this conversation only; another one's work is not shown here.
  const statusLabel = streamingStatusLabel(
    messages,
    isStreaming && replyOwned,
    compacting && summaryOwned,
  );
  const items = groupToolRuns(messages);
  const lastItemIndex = items.length - 1;
  const lastItem = items[lastItemIndex];
  // The running call shows in the last tool-run card when that card is the last item; the card then carries the phase.
  const runningInCard = runningCall && lastItem?.kind === "run" ? runningCall : undefined;
  // A running tool job names its phase (unloading, generating, reloading); it is more specific than the stream status.
  const statusText = runningInCard ? null : (toolPhase ?? statusLabel);
  // Messages a summary stands in for: they cannot be deleted or retried.
  const coveredIds = coveredMessageIds(messages);
  const lastUserMsgId = findLast(messages, (message) => message.role === "user")?.id;
  const lastMsgId = last?.id;

  const renderMessage = (msg: Message): ReactNode => {
    if (isSystemEvent(msg)) return <SystemEventLine key={msg.id} message={msg} />;
    return (
      <MessageBubble
        key={msg.id}
        message={msg}
        isLastUserMessage={msg.role === "user" && msg.id === lastUserMsgId}
        isStreaming={isStreaming}
        isLive={isStreaming && msg.id === lastMsgId}
        isCovered={coveredIds.has(msg.id)}
        readOnly={readOnly}
      />
    );
  };

  return (
    <div className={className} onScroll={onScroll}>
      <div className="message-list__items conversation-canvas__column">
        {items.map((item, index) => {
          if (item.kind === "message") return renderMessage(item.message);
          if (item.kind === "question") {
            return (
              <QuickReplies
                key={item.key}
                ask={item.ask}
                reply={userReplyAfter(messages, item.message.id)}
                canAnswer={quickReplies?.canAnswer ?? false}
                onAnswer={quickReplies?.onAnswer}
              />
            );
          }
          return (
            <ToolRunBlock
              key={item.key}
              run={item}
              inDispatch={inDispatch}
              live={isStreaming && replyOwned && index === lastItemIndex}
              running={index === lastItemIndex ? runningInCard : undefined}
            />
          );
        })}

        {statusText && (
          <div className="message-list__status">
            <Spinner size="tiny" />
            <Caption1>{statusText}</Caption1>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}

/** The last item that matches, or undefined. */
function findLast<T>(items: readonly T[], matches: (item: T) => boolean): T | undefined {
  for (let i = items.length - 1; i >= 0; i--) {
    if (matches(items[i])) return items[i];
  }
  return undefined;
}
