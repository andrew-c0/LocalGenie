import { useChatAnswers } from "../../hooks/useChatAnswers";
import { useChatStore } from "../../stores/chatStore";
import { useToolJobStore } from "../../stores/toolJobStore";
import { streamBelongsTo, summaryBelongsTo } from "../../utils/streamOwner";
import MessageList from "../chat/MessageList/MessageList";

/** The open conversation's messages. The list itself is shared with the Dispatch task transcript. */
export default function ChatArea() {
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const sessions = useChatStore((s) => s.sessions);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const compacting = useChatStore((s) => s.compacting);
  const activeStream = useChatStore((s) => s.activeStream);
  const compactingSessionId = useChatStore((s) => s.compactingSessionId);
  const answers = useChatAnswers();
  const toolPhase = useToolJobStore((s) =>
    activeSessionId ? s.phases[activeSessionId] : undefined,
  );
  const runningCall = useToolJobStore((s) =>
    activeSessionId ? s.running[activeSessionId] : undefined,
  );

  const session = sessions.find((s) => s.id === activeSessionId);
  if (!session) return null;

  return (
    <MessageList
      viewKey={session.id}
      messages={session.messages}
      isStreaming={isStreaming}
      compacting={compacting}
      replyOwned={streamBelongsTo(activeStream, session.id)}
      summaryOwned={summaryBelongsTo(compactingSessionId, session.id)}
      toolPhase={toolPhase}
      runningCall={runningCall}
      quickReplies={answers}
      className="conversation-canvas__transcript"
    />
  );
}
