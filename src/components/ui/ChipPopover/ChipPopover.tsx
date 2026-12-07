import { Button, Popover, PopoverSurface, PopoverTrigger } from "@fluentui/react-components";
import type { ReactElement, ReactNode } from "react";
import { Flex } from "../Flex/Flex";
import { BodyStrong } from "../Typography/Typography";
import "./ChipPopover.css";

interface ChipPopoverProps {
  /** The icon before the chip's text. */
  icon: ReactElement;
  /** The chip's text, for example "Tools 3". */
  text: string;
  /** The chip's title and accessible name. */
  label: string;
  /** The popover's heading. */
  heading: string;
  /** The popover's content, under the heading. */
  children: ReactNode;
  /** The foot of the popover, such as a link to the settings that own the list. */
  footer?: ReactNode;
}

/**
 * A chip under a message field: a small button with its text, and a popover above it with a heading, the
 * content and an optional foot. The tools and skills chips of a composer are built on it.
 */
export function ChipPopover({ icon, text, label, heading, children, footer }: ChipPopoverProps) {
  return (
    <Popover positioning="above-start">
      <PopoverTrigger disableButtonEnhancement>
        <Button
          type="button"
          size="small"
          appearance="secondary"
          icon={icon}
          title={label}
          aria-label={label}
        >
          {text}
        </Button>
      </PopoverTrigger>
      <PopoverSurface className="chip-popover__surface">
        <Flex direction="column" gap="s">
          <BodyStrong>{heading}</BodyStrong>
          {children}
          {footer}
        </Flex>
      </PopoverSurface>
    </Popover>
  );
}
