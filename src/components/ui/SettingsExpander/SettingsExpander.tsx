import { ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { useId, useState } from "react";
import { Flex } from "../Flex/Flex";
import { Body, Secondary } from "../Typography/Typography";
import "./SettingsExpander.css";

interface SettingsExpanderProps {
  title: string;
  /**
   * The text under the title. It wraps. An expander with a description does not also open with an intro or note
   * line: that text is merged into the description, so the panel starts with its rows or its state (a load, an error).
   */
  description?: string;
  /** The leading icon. The slot is kept even without one, so the text lines up with the child rows. */
  icon?: ReactNode;
  /** Shown at the end of the header, before the chevron, for example the app version. Read only. */
  value?: ReactNode;
  /**
   * A control at the end of the header, to the left of the chevron, such as a Switch. It is not inside the
   * toggle, so using it does not open or close the expander.
   */
  control?: ReactNode;
  /** Open state when the parent holds it. Leave out for an uncontrolled expander. */
  open?: boolean;
  /** Whether an uncontrolled expander starts open. Defaults to closed. */
  defaultOpen?: boolean;
  /** Called with the new open state whenever the user toggles the expander. */
  onOpenChange?: (open: boolean) => void;
  /**
   * The child rows, shown below the header and separated by hairlines. Other content (notes, bars, buttons) goes
   * here too: it is aligned with the rows' text and padded like them.
   */
  children: ReactNode;
}

/**
 * A setting row that opens to show more rows. The header is a row with a chevron; the whole header toggles,
 * except the `control`, which is layered above the toggle. The toggle is a native button, so Enter and Space
 * work, and it names the panel it opens. Closed rows stay mounted and hidden, so their state is kept.
 */
export function SettingsExpander({
  title,
  description,
  icon,
  value,
  control,
  open,
  defaultOpen = false,
  onOpenChange,
  children,
}: SettingsExpanderProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const panelId = `${id}-panel`;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = open ?? uncontrolledOpen;

  const toggle = () => {
    const next = !isOpen;
    if (open === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  return (
    <Flex direction="column" className="settings-expander">
      <Flex align="center" gap="m" className="settings-expander__header">
        <button
          type="button"
          className="settings-expander__toggle"
          aria-expanded={isOpen}
          aria-controls={panelId}
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          onClick={toggle}
        />
        <span className="settings-expander__icon">{icon}</span>
        <Flex direction="column" gap="xxs" grow className="settings-expander__copy">
          <Body id={titleId}>{title}</Body>
          {description && (
            <Secondary id={descriptionId} className="settings-expander__description">
              {description}
            </Secondary>
          )}
        </Flex>
        {value !== undefined && <Body className="settings-expander__value">{value}</Body>}
        {control !== undefined && <div className="settings-expander__control">{control}</div>}
        <span className="settings-expander__chevron" aria-hidden>
          {isOpen ? <ChevronUpRegular /> : <ChevronDownRegular />}
        </span>
      </Flex>
      <div id={panelId} className="settings-expander__panel" hidden={!isOpen}>
        {children}
      </div>
    </Flex>
  );
}
