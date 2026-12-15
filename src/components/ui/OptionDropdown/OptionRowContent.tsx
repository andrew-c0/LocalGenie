import type { ReactNode } from "react";
import { Flex } from "../Flex/Flex";
import { Body, Meta } from "../Typography/Typography";

interface OptionRowContentProps {
  /** The option's title. */
  label: string;
  /** Optional supporting line under the title. */
  description?: ReactNode;
}

/**
 * The text of a list option: the title, and an optional supporting line. Both stay on one line, so every
 * dropdown and searchable list shows its options the same way.
 */
export function OptionRowContent({ label, description }: OptionRowContentProps) {
  return (
    <Flex direction="column" gap="xxs">
      <Body className="option-dropdown__text">{label}</Body>
      {description && <Meta className="option-dropdown__text">{description}</Meta>}
    </Flex>
  );
}
