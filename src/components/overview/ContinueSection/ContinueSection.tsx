import { Button } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { useChatEntries, useDispatchEntries } from "../../../hooks/useConversationEntries";
import { useChatStore } from "../../../stores/chatStore";
import { useDispatchStore } from "../../../stores/dispatchStore";
import { errorMessage } from "../../../utils/errorMessage";
import { continueEntriesOf, continueRouteOf } from "../../../utils/overviewContinue";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../ui/Flex/Flex";
import { SectionTitle } from "../../ui/Typography/Typography";
import { ContinueCard } from "../ContinueCard/ContinueCard";
import "./ContinueSection.css";

/**
 * The three most recent conversations across Chat and Dispatch, as cards, with a link to each history. A failed read is
 * shown as a message; a read still running shows nothing, so no empty list flashes.
 */
export function ContinueSection() {
  const navigate = useNavigate();
  const chatEntries = useChatEntries();
  const dispatchEntries = useDispatchEntries();
  const chatError = useChatStore((s) => s.sessionsLoadError);
  const dispatchError = useDispatchStore((s) => s.loadError);
  const entries = continueEntriesOf([...chatEntries, ...dispatchEntries]);
  const failure = chatError ?? dispatchError;
  const now = Date.now();

  if (failure === null && entries.length === 0) return null;

  return (
    <Flex as="section" direction="column" gap="s" aria-label="Continue where you left off">
      <Flex align="center" justify="between" gap="s" wrap>
        <SectionTitle>Continue where you left off</SectionTitle>
        <Flex align="center" gap="xs">
          <Button appearance="subtle" onClick={() => navigate("/chat/history")}>
            All chats
          </Button>
          <Button appearance="subtle" onClick={() => navigate("/dispatch/history")}>
            All Dispatch
          </Button>
        </Flex>
      </Flex>
      {failure !== null && (
        <ErrorBanner message={`Could not read the conversations. ${errorMessage(failure)}`} />
      )}
      <div className="continue-section__cards">
        {entries.map((entry) => (
          <ContinueCard
            key={`${entry.status === null ? "chat" : "dispatch"}-${entry.id}`}
            entry={entry}
            now={now}
            onOpen={() => navigate(continueRouteOf(entry))}
          />
        ))}
      </div>
    </Flex>
  );
}
