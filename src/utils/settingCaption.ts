/** The one caption line a setting row may show, and whether it is a warning. */
export interface SettingCaption {
  text: string;
  warning: boolean;
}

interface CaptionSources {
  /** A saved value the engine ignores. Shown first. */
  warning?: string;
  /** Why the control cannot be changed for this model. */
  disabledReason?: string;
  /** Extra context that does not block the control. */
  note?: string;
}

/**
 * Picks the single caption for a setting row: a warning beats the reason a control is disabled, and
 * both beat a note. Null when there is nothing to show.
 */
export function settingCaption({
  warning,
  disabledReason,
  note,
}: CaptionSources): SettingCaption | null {
  if (warning) return { text: warning, warning: true };
  if (disabledReason) return { text: disabledReason, warning: false };
  if (note) return { text: note, warning: false };
  return null;
}
