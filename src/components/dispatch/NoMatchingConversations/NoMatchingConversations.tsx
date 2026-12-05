import { Button } from "@fluentui/react-components";
import { Flex } from "../../ui/Flex/Flex";
import { Body } from "../../ui/Typography/Typography";

interface NoMatchingConversationsProps {
  /** The search as the user typed it. */
  query: string;
  onClear: () => void;
}

/** The search found no conversation: the query, and a button that clears the search. */
export function NoMatchingConversations({ query, onClear }: NoMatchingConversationsProps) {
  return (
    <Flex align="center" gap="s">
      <Body>{`No conversations match "${query.trim()}".`}</Body>
      <Button appearance="secondary" onClick={onClear}>
        Clear
      </Button>
    </Flex>
  );
}
