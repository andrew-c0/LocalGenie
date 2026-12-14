import type { ReactNode } from "react";
import { Flex } from "../Flex/Flex";
import { HelpLabel } from "../HelpLabel/HelpLabel";
import { Body, Secondary } from "../Typography/Typography";
import "./SettingsRowCard.css";

interface SettingsRowCardProps {
  title: string;
  /** One short line under the title. */
  description?: string;
  /** The longer explanation, shown from an info icon beside the title. */
  help?: string;
  /** A leading icon. Rows without one line up their text with the rows that have one. */
  icon?: ReactNode;
  /** Small tags after the title on its line, for example a risk badge. */
  badges?: ReactNode;
  /** A message under the text: a problem with the value, or a notice. Wraps; never moves the control. */
  message?: string | null;
  /**
   * Colours the message: an error for a value that was not saved, a warning for one that works differently, and
   * neutral for a plain note. Defaults to an error.
   */
  messageTone?: "error" | "warning" | "neutral";
  /** Puts the control on its own line at full width, for text inputs. */
  block?: boolean;
  /** The control at the end: a switch, a button, an input, a spin button, a dropdown or a segmented control. */
  children?: ReactNode;
}

/** The class of a row's message: coloured for an error or a warning, the default text colour for a note. */
function messageClassName(tone: "error" | "warning" | "neutral"): string {
  switch (tone) {
    case "error":
      return "settings-row-card__message settings-row-card__message--error";
    case "warning":
      return "settings-row-card__message settings-row-card__message--warning";
    case "neutral":
      return "settings-row-card__message";
  }
}

/**
 * One setting as a card: a leading icon, the title with its description and message, and the control at
 * the end. Long text wraps in the text column and never squeezes the control, which keeps a fixed width.
 */
export function SettingsRowCard({
  title,
  description,
  help,
  icon,
  badges,
  message,
  messageTone = "error",
  block = false,
  children,
}: SettingsRowCardProps) {
  const labelNode = help ? <HelpLabel label={title} help={help} /> : <Body>{title}</Body>;
  const titleNode = badges ? (
    <Flex align="center" gap="xs" wrap>
      {labelNode}
      {badges}
    </Flex>
  ) : (
    labelNode
  );
  const headline = (
    <Flex align="center" gap="m" className="settings-row-card__text">
      {icon && <span className="settings-row-card__icon">{icon}</span>}
      <Flex direction="column" gap="none" className="settings-row-card__copy">
        {titleNode}
        {description && <Secondary>{description}</Secondary>}
        {message && <Secondary className={messageClassName(messageTone)}>{message}</Secondary>}
      </Flex>
    </Flex>
  );

  if (block) {
    return (
      <Flex
        direction="column"
        gap="s"
        align="stretch"
        className="settings-row-card settings-row-card--block"
      >
        {headline}
        {children && <div className="settings-row-card__control">{children}</div>}
      </Flex>
    );
  }

  return (
    <Flex align="center" justify="between" gap="m" wrap className="settings-row-card">
      {headline}
      {children && <div className="settings-row-card__control">{children}</div>}
    </Flex>
  );
}
