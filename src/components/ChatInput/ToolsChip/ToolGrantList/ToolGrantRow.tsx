import { Button } from "@fluentui/react-components";
import { Flex } from "../../../ui/Flex/Flex";
import { Body } from "../../../ui/Typography/Typography";

interface ToolGrantRowProps {
  label: string;
  onRemove: () => void;
}

/** One grant in the revoke list: its label, cut with an ellipsis, and a Remove button that revokes it at once. */
export function ToolGrantRow({ label, onRemove }: ToolGrantRowProps) {
  return (
    <Flex align="center" gap="s">
      <Flex grow align="center">
        <Body as="span" truncate title={label}>
          {label}
        </Body>
      </Flex>
      <Button appearance="secondary" onClick={onRemove} aria-label={`Remove: ${label}`}>
        Remove
      </Button>
    </Flex>
  );
}
