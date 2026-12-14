import type { ReactNode } from "react";
import { settingCaption } from "../../../utils/settingCaption";
import { LockedTooltip } from "../../ui/LockedTooltip/LockedTooltip";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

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
  /** One short line under the title that always shows, such as an estimate. */
  description?: string;
  /** Why the setting is locked while the model is loaded. Shown as a tooltip on the control. */
  lockedReason?: string;
  /** Why the typed value is not saved. Shown in place of the caption until the value is valid. */
  problem?: string;
  /** Puts the control on its own line at full width, for text inputs and text areas. */
  block?: boolean;
  children: ReactNode;
}

/** An error for a value that is not saved, a warning for one that works differently, else a plain note. */
function toneOf(
  problem: string | undefined,
  isWarning: boolean | undefined,
): "error" | "warning" | "neutral" {
  if (problem) return "error";
  return isWarning ? "warning" : "neutral";
}

/** A model setting as a row card: the label with its info icon, and the control. The row shows one message at most. */
export default function SettingField({
  label,
  info,
  disabledReason,
  warning,
  note,
  description,
  lockedReason,
  problem,
  block,
  children,
}: SettingFieldProps) {
  const caption = settingCaption({ warning, disabledReason, note });
  const message = problem ?? caption?.text ?? null;
  return (
    <SettingsRowCard
      title={label}
      help={info}
      description={description}
      message={message}
      messageTone={toneOf(problem, caption?.warning)}
      block={block}
    >
      <LockedTooltip reason={lockedReason ?? null}>{children}</LockedTooltip>
    </SettingsRowCard>
  );
}
