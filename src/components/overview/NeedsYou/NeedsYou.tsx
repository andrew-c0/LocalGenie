import { useDispatchEntries } from "../../../hooks/useConversationEntries";
import { waitingEntriesOf } from "../../../utils/overviewNeeds";
import { Flex } from "../../ui/Flex/Flex";
import { SectionTitle } from "../../ui/Typography/Typography";
import { NeedsYouCard } from "../NeedsYouCard/NeedsYouCard";

/**
 * The Dispatch conversations that wait on the user, newest first, each a card that answers in place where it can. The
 * section is hidden when nothing waits.
 */
export function NeedsYou() {
  const entries = useDispatchEntries();
  const waiting = waitingEntriesOf(entries);
  const now = Date.now();
  if (waiting.length === 0) return null;

  return (
    <Flex as="section" direction="column" gap="s" aria-label="Needs you">
      <SectionTitle>Needs you</SectionTitle>
      {waiting.map((entry) => (
        <NeedsYouCard key={entry.id} entry={entry} now={now} />
      ))}
    </Flex>
  );
}
