import { Button, Popover, PopoverSurface, PopoverTrigger } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  type ContextBreakdownData,
  contextSplit,
  contextUsedLabel,
} from "../../../utils/contextBreakdown";
import { formatCount } from "../../../utils/format";
import { ContextBreakdown } from "../ContextBreakdown/ContextBreakdown";
import { ContextRing } from "../ContextRing/ContextRing";
import { Flex } from "../Flex/Flex";
import { BodyStrong, Meta } from "../Typography/Typography";
import "./ContextButton.css";

interface ContextButtonProps {
  breakdown: ContextBreakdownData;
  /** The explanation under the popover's title: what the parts are. */
  description: string;
  /** The popover's foot, such as the chat's Compact now. It gets `close` to shut the popover before it opens a dialog. */
  footer?: (close: () => void) => ReactNode;
}

/**
 * The context of the next request, as a button in the composer's row: a small ring and the used percentage (or the
 * used tokens while the window is not known). Its popover lists what fills the context, with the owner's foot.
 */
export function ContextButton({ breakdown, description, footer }: ContextButtonProps) {
  const [open, setOpen] = useState(false);
  const split = contextSplit(breakdown);
  const known = breakdown.windowTokens !== null;
  const text = known
    ? `Context ${breakdown.percentUsed}%`
    : `Context ${formatCount(breakdown.usedTokens)}`;
  const label = `Context, ${contextUsedLabel(breakdown)}`;

  return (
    <Popover open={open} onOpenChange={(_, data) => setOpen(data.open)} positioning="above-start">
      <PopoverTrigger disableButtonEnhancement>
        <Button
          type="button"
          appearance="secondary"
          icon={
            <ContextRing small textPercent={split.textPercent} filePercent={split.filePercent} />
          }
          title={label}
          aria-label={label}
        >
          {text}
        </Button>
      </PopoverTrigger>
      <PopoverSurface className="context-button__surface">
        <Flex direction="column" gap="s">
          <BodyStrong>Context for the next request</BodyStrong>
          <Meta>{description}</Meta>
          <ContextBreakdown breakdown={breakdown} />
          {footer?.(() => setOpen(false))}
        </Flex>
      </PopoverSurface>
    </Popover>
  );
}
