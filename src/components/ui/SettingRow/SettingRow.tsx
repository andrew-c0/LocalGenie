import type { ReactNode } from "react";
import { Flex } from "../Flex/Flex";
import { HelpLabel } from "../HelpLabel/HelpLabel";
import { Body, Meta } from "../Typography/Typography";
import "./SettingRow.css";

interface SettingRowProps {
  label: string;
  /** The longer explanation, shown from an info icon beside the label. */
  help?: string;
  /** One short line under the label, only when it is essential. */
  caption?: string;
  /** Shows the caption as a warning, for a setting that is ignored or cannot work as saved. */
  warning?: boolean;
  /** Puts the control on its own line at full width, for text inputs and text areas. */
  block?: boolean;
  /** The control: a switch, a button, a spin button, a slider. */
  children: ReactNode;
}

/**
 * One setting: its label, with the help icon, on the left and the control on the right. A narrow
 * card wraps the control under the label. A block row always puts the control under the label.
 */
export function SettingRow({
  label,
  help,
  caption,
  warning = false,
  block = false,
  children,
}: SettingRowProps) {
  const labelNode = help ? <HelpLabel label={label} help={help} /> : <Body>{label}</Body>;
  const captionNode = caption && (
    <Meta
      className={
        warning ? "setting-row__caption setting-row__caption--warning" : "setting-row__caption"
      }
    >
      {caption}
    </Meta>
  );

  if (block) {
    return (
      <Flex direction="column" gap="xs" className="setting-row setting-row--block">
        {labelNode}
        <div className="setting-row__control">{children}</div>
        {captionNode}
      </Flex>
    );
  }

  return (
    <Flex align="center" justify="between" gap="m" wrap className="setting-row">
      <Flex direction="column" gap="xxs" className="setting-row__label">
        {labelNode}
        {captionNode}
      </Flex>
      <div className="setting-row__control">{children}</div>
    </Flex>
  );
}
