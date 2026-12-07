import { useDispatchStore } from "../../../stores/dispatchStore";
import { useModelStore } from "../../../stores/modelStore";
import { WelcomeLanding } from "../../ui/WelcomeLanding/WelcomeLanding";
import { DispatchLoadStatus } from "../DispatchLoadStatus/DispatchLoadStatus";
import { DispatchTabs } from "../DispatchTabs/DispatchTabs";
import { MemorySuggestionsLine } from "../MemorySuggestionsLine/MemorySuggestionsLine";
import { NewConversation } from "../NewConversation/NewConversation";

/**
 * The Dispatch landing on `/dispatch`, laid out as the chat's: the server status and what Dispatch does, then the two
 * tabs over the conversations (or their load state). The message field that starts a conversation shows on the
 * Conversations tab only; the Scheduled tab links to the schedules.
 */
export function DispatchLanding() {
  const serverRunning = useModelStore((s) => s.serverStatus.running);
  const modelCount = useModelStore((s) => s.serverStatus.models.length);
  const loaded = useDispatchStore((s) => s.loaded);
  const tasks = useDispatchStore((s) => s.tasks);
  const tab = useDispatchStore((s) => s.landingTab);
  const setTab = useDispatchStore((s) => s.setLandingTab);

  return (
    <>
      <WelcomeLanding
        serverRunning={serverRunning}
        modelCount={modelCount}
        stoppedHint="Start the server from the model selector to run conversations"
        title="Dispatch"
        text="Conversations are worked on in the background, on the model you load. They keep going while LocalGenie runs in the tray."
      >
        {loaded ? (
          <>
            <MemorySuggestionsLine />
            <DispatchTabs tasks={tasks} tab={tab} onTabChange={setTab} />
          </>
        ) : (
          <DispatchLoadStatus />
        )}
      </WelcomeLanding>
      {tab === "conversations" && <NewConversation />}
    </>
  );
}
