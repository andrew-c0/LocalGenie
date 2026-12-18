import { type ReactNode, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import ChatArea from "../../components/ChatArea/ChatArea";
import ChatInput from "../../components/ChatInput/ChatInput";
import {
  ChatHeaderActions,
  type ChatHeaderSession,
} from "../../components/chat/ChatHeaderActions/ChatHeaderActions";
import { ChatWelcome } from "../../components/chat/ChatWelcome/ChatWelcome";
import { ConversationMessagesState } from "../../components/chat/ConversationMessagesState/ConversationMessagesState";
import MissingFileBanner from "../../components/chat/MissingFileBanner/MissingFileBanner";
import { NewChatInput } from "../../components/chat/NewChatInput/NewChatInput";
import { ConversationCanvas } from "../../components/ui/ConversationCanvas/ConversationCanvas";
import { StateBlock } from "../../components/ui/StateBlock/StateBlock";
import { useConversationMessages } from "../../hooks/useConversationMessages";
import { useBreadcrumbLabel } from "../../navigation/useBreadcrumbLabel";
import { hasMessages, useChatStore } from "../../stores/chatStore";
import type { ChatSession } from "../../types";

/** What the page reads of the open conversation. A picked copy, so streamed message updates do not re-render the page. */
interface OpenConversation extends ChatHeaderSession {
  /** True while the conversation has no messages (a draft). A stored conversation that is not read yet is not empty. */
  isEmpty: boolean;
}

/** The open conversation of the route, or null when it is missing or is a Dispatch task (not a chat). */
function openConversationOf(
  sessions: readonly ChatSession[],
  sessionId: string | undefined,
): OpenConversation | null {
  const session = sessions.find((s) => s.id === sessionId && s.kind !== "dispatch");
  if (!session) return null;
  return {
    id: session.id,
    title: session.title,
    pinned: session.pinned,
    settingsOverrides: session.settingsOverrides,
    isEmpty: !hasMessages(session),
  };
}

/** The breadcrumb text while the conversation's title is not known: it is missing, or still loading. */
const UNKNOWN_CONVERSATION_LABEL = "Conversation";

/**
 * Chat workspace. `/chat` shows the welcome content; `/chat/:sessionId` opens that conversation.
 * The URL is the source of truth: the store's active session follows it.
 */
export default function ChatPage() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const setActiveSession = useChatStore((s) => s.setActiveSession);
  const discardEmptySessions = useChatStore((s) => s.discardEmptySessions);
  // Sessions may still be loading when the page opens, so a missing id is shown, not redirected. A Dispatch
  // task's session is not a chat, so its id reads as a missing conversation here.
  const activeSession = useChatStore(useShallow((s) => openConversationOf(s.sessions, sessionId)));
  // The open conversation's messages are read when it opens; the transcript waits for them.
  const messageLoad = useConversationMessages(activeSession?.id ?? null);

  // The last breadcrumb is the conversation's title, so a renamed chat updates the trail.
  useBreadcrumbLabel(
    sessionId === undefined ? null : (activeSession?.title ?? UNKNOWN_CONVERSATION_LABEL),
  );

  // An empty conversation is a draft: it goes once the user moves on without sending anything.
  useEffect(() => {
    setActiveSession(sessionId ?? null);
    discardEmptySessions(sessionId ?? null);
  }, [sessionId, setActiveSession, discardEmptySessions]);

  useEffect(() => () => discardEmptySessions(null), [discardEmptySessions]);

  let content: ReactNode;
  if (activeSession) {
    content = (
      <>
        {messageLoad.status === "loaded" ? (
          <ChatArea />
        ) : (
          <ConversationMessagesState load={messageLoad} />
        )}
        {activeSession.isEmpty && (
          <div className="conversation-canvas__dock">
            <div className="conversation-canvas__column">
              <MissingFileBanner />
            </div>
          </div>
        )}
        <ChatInput />
      </>
    );
  } else if (sessionId) {
    // The breadcrumb's "Chat" crumb leads back to the landing, so no button is needed here.
    content = (
      <div className="conversation-canvas__empty">
        <StateBlock icon="🔎" message="This conversation no longer exists." />
      </div>
    );
  } else {
    content = (
      <>
        <ChatWelcome />
        <NewChatInput />
      </>
    );
  }

  return (
    <ConversationCanvas>
      {activeSession && <ChatHeaderActions session={activeSession} />}
      {content}
    </ConversationCanvas>
  );
}
