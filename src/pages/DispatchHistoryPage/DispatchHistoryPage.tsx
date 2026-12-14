import { useNavigate } from "react-router-dom";
import { DispatchConversationMenu } from "../../components/dispatch/DispatchConversationMenu/DispatchConversationMenu";
import { DispatchLoadStatus } from "../../components/dispatch/DispatchLoadStatus/DispatchLoadStatus";
import { ConversationCanvas } from "../../components/ui/ConversationCanvas/ConversationCanvas";
import { ConversationHistory } from "../../components/ui/ConversationHistory/ConversationHistory";
import { useDispatchEntries } from "../../hooks/useConversationEntries";
import { useDispatchStore } from "../../stores/dispatchStore";
import { DISPATCH_HISTORY_FILTERS, keepsDispatchEntry } from "../../utils/conversationHistory";

/**
 * Every Dispatch conversation on one page, the hand-started and the scheduled ones: a search over titles and messages,
 * the filters (Needs you, Working), then the conversations grouped by date. A row opens the conversation; its menu
 * renames it.
 */
export default function DispatchHistoryPage() {
  const navigate = useNavigate();
  const loaded = useDispatchStore((s) => s.loaded);
  const entries = useDispatchEntries();

  return (
    <ConversationCanvas>
      <div className="conversation-canvas__transcript">
        <div className="conversation-canvas__column">
          {loaded ? (
            <ConversationHistory
              entries={entries}
              filters={DISPATCH_HISTORY_FILTERS}
              keeps={keepsDispatchEntry}
              onOpen={(entry) => navigate(`/dispatch/${encodeURIComponent(entry.id)}`)}
              renderMenu={(entry) => <DispatchConversationMenu entry={entry} />}
              emptyMessage="No Dispatch conversations yet. Start one from the Dispatch landing."
              filterEmptyMessage="No conversation is pinned, needs you or is working right now."
            />
          ) : (
            <DispatchLoadStatus />
          )}
        </div>
      </div>
    </ConversationCanvas>
  );
}
