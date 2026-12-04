import type { ReactNode } from "react";
import { settingCaption } from "../../../utils/settingCaption";
import { SettingRow } from "../../ui/SettingRow/SettingRow";

interface SettingFieldProps {
  label: string;
  /** What the setting does. Shown from the info icon. */
  info: string;
  /** Why the control is disabled for this model. Set only when it cannot be changed. */
  disabledReason?: string;
  /** A saved value the engine ignores, or a setting that cannot work as saved. Shown in place of the disabled reason. */
  warning?: string;
  /** Extra context that does not block the control, such as a heuristic. */
  note?: string;
  /** Puts the control on its own line at full width, for text inputs and text areas. */
  block?: boolean;
  children: ReactNode;
}

/** A model setting as a row: the label with its info icon, and the control. The row shows one caption at most. */
export default function SettingField({
  label,
  info,
  disabledReason,
  warning,
  note,
  block,
  children,
}: SettingFieldProps) {
  const caption = settingCaption({ warning, disabledReason, note });
  return (
    <SettingRow
      label={label}
      help={info}
      caption={caption?.text}
      warning={caption?.warning}
      block={block}
    >
      {children}
    </SettingRow>
  );
}
