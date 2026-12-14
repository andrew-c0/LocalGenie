import { useNavigate } from "react-router-dom";
import { useChatEntries } from "../../../hooks/useConversationEntries";
import { ConversationLanding } from "../../ui/ConversationLanding/ConversationLanding";
import { WelcomeLanding } from "../../ui/WelcomeLanding/WelcomeLanding";
import { ChatConversationMenu } from "../ChatConversationMenu/ChatConversationMenu";

/**
 * The chat landing's content: the last conversation, the pinned and recent ones, and the row to the full history. The
 * message box under it is NewChatInput, which the page places below this; typing there starts a conversation.
 */
export function ChatWelcome() {
  const navigate = useNavigate();
  const entries = useChatEntries();

  return (
    <WelcomeLanding>
      <ConversationLanding
        entries={entries}
        totalCount={entries.length}
        actionLabel="Continue"
        emptyMessage="No conversations yet. Type below to start one. Nothing leaves your machine."
        onOpen={(entry) => navigate(`/chat/${entry.id}`)}
        onShowAll={() => navigate("/chat/history")}
        renderMenu={(entry) => <ChatConversationMenu entry={entry} />}
      />
    </WelcomeLanding>
  );
}
