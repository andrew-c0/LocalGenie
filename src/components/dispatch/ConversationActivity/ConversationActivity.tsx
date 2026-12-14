import type { ToolActivityEntry } from "../../../utils/dispatchToolActivity";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong } from "../../ui/Typography/Typography";
import { ConversationNotes } from "../ConversationNotes/ConversationNotes";
import { ToolActivityPanel } from "../ToolActivityPanel/ToolActivityPanel";

interface ConversationActivityProps {
  notes: string;
  /** Newest first. */
  entries: readonly ToolActivityEntry[];
  /** Called after a tool call is shown in the transcript, so the panel can close over it. */
  onShown: () => void;
}

/**
 * What the activity panel holds for a Dispatch conversation: the plan and notes, then every tool call, stacked. It
 * sits over the transcript and scrolls as a whole, so the sections need no height of their own.
 */
export function ConversationActivity({ notes, entries, onShown }: ConversationActivityProps) {
  return (
    <Flex direction="column" gap="m">
      <Flex as="section" direction="column" gap="xs">
        <BodyStrong>Plan and notes</BodyStrong>
        <ConversationNotes notes={notes} />
      </Flex>
      <Flex as="section" direction="column" gap="xs">
        <BodyStrong>{`Tool calls (${entries.length})`}</BodyStrong>
        <ToolActivityPanel entries={entries} onShown={onShown} />
      </Flex>
    </Flex>
  );
}
