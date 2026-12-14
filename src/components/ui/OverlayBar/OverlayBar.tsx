import { Button } from "@fluentui/react-components";
import { ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import type { KeyboardEvent, Ref } from "react";
import { Body, Meta } from "../Typography/Typography";
import "./OverlayBar.css";

interface OverlayBarProps {
  ref?: Ref<HTMLButtonElement>;
  open: boolean;
  /** The bar's name, such as "Advanced settings" or "Plan and notes". */
  label: string;
  /** The current values in one line, shown on the bar so they can be read while it is closed. */
  summary: string;
  /** The id of the overlay panel the bar opens. */
  panelId: string;
  /** True while the panel cannot open, e.g. while a job runs. */
  disabled: boolean;
  onToggle: () => void;
}

/**
 * A full-width bar above a composer that opens an overlay panel over the content, growing up from the bar. The bar
 * stays where it is: opening it does not move what is below. Escape closes it from the bar too, so focus stays here.
 */
export function OverlayBar({
  ref,
  open,
  label,
  summary,
  panelId,
  disabled,
  onToggle,
}: OverlayBarProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (open && event.key === "Escape") onToggle();
  };

  return (
    <div className="overlay-bar">
      <Button
        ref={ref}
        appearance="subtle"
        className="overlay-bar__header"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        icon={open ? <ChevronDownRegular aria-hidden /> : <ChevronUpRegular aria-hidden />}
        iconPosition="after"
        onClick={onToggle}
        onKeyDown={onKeyDown}
      >
        <span className="overlay-bar__text">
          <Body as="span">{label}</Body>
          <Meta as="span" className="overlay-bar__summary">
            {summary}
          </Meta>
        </span>
      </Button>
    </div>
  );
}
