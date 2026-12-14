import { useNavigate } from "react-router-dom";
import { useDispatchEntries } from "../../../hooks/useConversationEntries";
import { useDispatchStore } from "../../../stores/dispatchStore";
import { ConversationLanding } from "../../ui/ConversationLanding/ConversationLanding";
import { WelcomeLanding } from "../../ui/WelcomeLanding/WelcomeLanding";
import { DispatchLoadStatus } from "../DispatchLoadStatus/DispatchLoadStatus";
import { LandingSchedules } from "../LandingSchedules/LandingSchedules";
import { MemorySuggestionsLine } from "../MemorySuggestionsLine/MemorySuggestionsLine";
import { NewConversation } from "../NewConversation/NewConversation";

/**
 * The Dispatch landing on `/dispatch`, laid out as the chat's: the last conversation started by hand with the pinned
 * and recent ones, the row to the full history, then the scheduled conversations. The message field that starts a
 * conversation is at the foot. The cards carry no menu; pin and rename are in the history and on the conversation.
 */
export function DispatchLanding() {
  const navigate = useNavigate();
  const loaded = useDispatchStore((s) => s.loaded);
  const entries = useDispatchEntries();
  const handStarted = entries.filter((entry) => entry.scheduleId === null);

  return (
    <>
      <WelcomeLanding>
        {loaded ? (
          <>
            <MemorySuggestionsLine />
            <ConversationLanding
              entries={handStarted}
              totalCount={entries.length}
              actionLabel="Open"
              emptyMessage="No conversations yet. Message Dispatch below to start one. It keeps working while LocalGenie runs in the tray."
              onOpen={(entry) => navigate(`/dispatch/${entry.id}`)}
              onShowAll={() => navigate("/dispatch/history")}
            />
            <LandingSchedules entries={entries} />
          </>
        ) : (
          <DispatchLoadStatus />
        )}
      </WelcomeLanding>
      <NewConversation />
    </>
  );
}
