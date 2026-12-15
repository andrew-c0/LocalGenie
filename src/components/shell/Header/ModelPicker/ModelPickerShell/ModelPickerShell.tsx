import { PopoverSurface } from "@fluentui/react-components";
import type { ReactNode } from "react";
import "./ModelPickerShell.css";

interface ModelPickerShellProps {
  /** The popover's accessible name. */
  label: string;
  /** Full-width notices above the columns, such as an error or the CLI lock. */
  notices?: ReactNode;
  /** The left column: the selected model's details and its actions. */
  details: ReactNode;
  /** The right column: the search and the list. */
  list: ReactNode;
}

/**
 * The header's model popovers. The popover is the trigger's width. Two columns side by side, the details at the
 * left; on a narrow popover the columns stack (see the container query in ModelPickerShell.css).
 */
export function ModelPickerShell({ label, notices, details, list }: ModelPickerShellProps) {
  return (
    <PopoverSurface className="model-picker" aria-label={label}>
      {notices}
      <div className="model-picker__columns">
        <div className="model-picker__details">{details}</div>
        <div className="model-picker__list">{list}</div>
      </div>
    </PopoverSurface>
  );
}
