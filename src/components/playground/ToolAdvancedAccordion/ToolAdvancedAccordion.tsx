import { Button } from "@fluentui/react-components";
import { ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import type { KeyboardEvent, Ref } from "react";
import { ADVANCED_SETTINGS_LABEL } from "../../../utils/playgroundText";
import { Body, Meta } from "../../ui/Typography/Typography";
import "./ToolAdvancedAccordion.css";

interface ToolAdvancedAccordionProps {
  ref?: Ref<HTMLButtonElement>;
  open: boolean;
  /** The current values in one line, shown on the header so the settings can be read while closed. */
  summary: string;
  /** The id of the overlay panel the header opens. */
  panelId: string;
  /** True while a job runs: the settings cannot be opened then. */
  disabled: boolean;
  onToggle: () => void;
}

/**
 * The header of a tool's advanced settings, docked above its notices. It stays where it is: opening it does not move
 * the composer. The settings themselves are the overlay panel over the content area. Escape closes it from the header
 * too, so focus stays here.
 */
export function ToolAdvancedAccordion({
  ref,
  open,
  summary,
  panelId,
  disabled,
  onToggle,
}: ToolAdvancedAccordionProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (open && event.key === "Escape") onToggle();
  };

  return (
    <div className="tool-advanced">
      <Button
        ref={ref}
        appearance="subtle"
        className="tool-advanced__header"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        icon={open ? <ChevronDownRegular aria-hidden /> : <ChevronUpRegular aria-hidden />}
        iconPosition="after"
        onClick={onToggle}
        onKeyDown={onKeyDown}
      >
        <span className="tool-advanced__text">
          <Body as="span">{ADVANCED_SETTINGS_LABEL}</Body>
          <Meta as="span" className="tool-advanced__summary">
            {summary}
          </Meta>
        </span>
      </Button>
    </div>
  );
}
