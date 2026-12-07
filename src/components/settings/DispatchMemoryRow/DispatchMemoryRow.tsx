import { Button } from "@fluentui/react-components";
import type { DispatchMemory } from "../../../types";
import { Flex } from "../../ui/Flex/Flex";
import { Body } from "../../ui/Typography/Typography";

interface DispatchMemoryRowProps {
  /** An active entry. */
  entry: DispatchMemory;
  onEdit: () => void;
  onDelete: () => void;
}

/** One active memory entry in Settings: its text, Edit and Delete. */
export function DispatchMemoryRow({ entry, onEdit, onDelete }: DispatchMemoryRowProps) {
  return (
    <Flex align="center" gap="m">
      <Flex direction="column" grow>
        <Body>{entry.content}</Body>
      </Flex>
      <Button size="small" appearance="secondary" onClick={onEdit}>
        Edit
      </Button>
      <Button size="small" appearance="secondary" onClick={onDelete}>
        Delete
      </Button>
    </Flex>
  );
}
