import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ChatConversationMenu } from "../../components/chat/ChatConversationMenu/ChatConversationMenu";
import { ConversationCanvas } from "../../components/ui/ConversationCanvas/ConversationCanvas";
import { ConversationHistory } from "../../components/ui/ConversationHistory/ConversationHistory";
import { useChatEntries } from "../../hooks/useConversationEntries";
import { useChatStore } from "../../stores/chatStore";
import { CHAT_HISTORY_FILTERS, keepsChatEntry } from "../../utils/conversationHistory";

/**
 * Every chat on one page: a search over titles and messages, the filters, and the chats grouped by date. A row opens the
 * chat; its menu renames, pins or deletes it. Empty drafts are not listed.
 */
export default function ChatHistoryPage() {
  const navigate = useNavigate();
  const entries = useChatEntries();
  const setActiveSession = useChatStore((s) => s.setActiveSession);

  // No chat is open on this page, so the store's active session is cleared.
  useEffect(() => {
    setActiveSession(null);
  }, [setActiveSession]);

  return (
    <ConversationCanvas>
      <div className="conversation-canvas__transcript">
        <div className="conversation-canvas__column">
          <ConversationHistory
            entries={entries}
            filters={CHAT_HISTORY_FILTERS}
            keeps={keepsChatEntry}
            onOpen={(entry) => navigate(`/chat/${entry.id}`)}
            renderMenu={(entry) => <ChatConversationMenu entry={entry} />}
            emptyMessage="No conversations yet. Start one from the chat landing."
            filterEmptyMessage="No conversation is pinned yet, or has a file."
          />
        </div>
      </div>
    </ConversationCanvas>
  );
}
