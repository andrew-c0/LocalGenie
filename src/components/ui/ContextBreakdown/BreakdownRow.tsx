import type { ContextRow } from "../../../utils/contextBreakdown";
import { formatWhole } from "../../../utils/format";
import { Flex } from "../Flex/Flex";
import { Body, Meta } from "../Typography/Typography";

interface BreakdownRowProps {
  row: ContextRow;
}

/** One part of a context: its colour swatch, its label and count, and its estimated tokens. */
export function BreakdownRow({ row }: BreakdownRowProps) {
  return (
    <Flex align="center" justify="between" gap="s" className="context-breakdown__row">
      <Flex align="center" gap="xs">
        <span className={`context-breakdown__swatch context-breakdown__segment--${row.id}`} />
        <Body>{row.label}</Body>
        {row.detail && <Meta>{row.detail}</Meta>}
      </Flex>
      <Meta>~{formatWhole(row.tokens)}</Meta>
    </Flex>
  );
}
