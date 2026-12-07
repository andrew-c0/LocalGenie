import { Button } from "@fluentui/react-components";
import type { DispatchMemory } from "../../../types";
import { Flex } from "../../ui/Flex/Flex";
import { Body } from "../../ui/Typography/Typography";

interface DispatchSuggestionRowProps {
  /** A suggestion a conversation made, waiting for the user. */
  suggestion: DispatchMemory;
  onAccept: () => void;
  onEdit: () => void;
  onReject: () => void;
}

/** One suggested memory in Settings: its text, and Accept, Edit or Reject. Nothing uses it until it is accepted. */
export function DispatchSuggestionRow({
  suggestion,
  onAccept,
  onEdit,
  onReject,
}: DispatchSuggestionRowProps) {
  return (
    <Flex align="center" gap="m">
      <Flex direction="column" grow>
        <Body>{suggestion.content}</Body>
      </Flex>
      <Button size="small" appearance="primary" onClick={onAccept}>
        Accept
      </Button>
      <Button size="small" appearance="secondary" onClick={onEdit}>
        Edit
      </Button>
      <Button size="small" appearance="secondary" onClick={onReject}>
        Reject
      </Button>
    </Flex>
  );
}
