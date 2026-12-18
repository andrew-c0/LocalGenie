import type { ConversationMessages } from "../../../hooks/useConversationMessages";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonLines } from "../../ui/Skeletons/SkeletonLines";

interface ConversationMessagesStateProps {
  /** How the open conversation's messages are read. */
  load: ConversationMessages;
}

/**
 * The transcript area while a conversation's messages are read: a skeleton of text lines, or the failure with Try
 * again. Nothing once they are loaded; the caller shows the transcript then.
 */
export function ConversationMessagesState({ load }: ConversationMessagesStateProps) {
  if (load.status === "loaded") return null;
  if (load.status === "error") {
    return (
      <div className="conversation-canvas__empty">
        <RetryBlock
          error={load.error}
          subject="This conversation"
          lead="Could not open this conversation."
          onRetry={load.retry}
        />
      </div>
    );
  }
  return (
    <div className="conversation-canvas__transcript">
      <div className="conversation-canvas__column">
        <SkeletonLines lines={6} />
      </div>
    </div>
  );
}
