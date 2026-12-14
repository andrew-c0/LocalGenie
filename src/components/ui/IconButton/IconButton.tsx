import { Button, Tooltip } from "@fluentui/react-components";
import type { ReactElement } from "react";
import "./IconButton.css";

interface IconButtonProps {
  /** The icon, drawn alone. */
  icon: ReactElement;
  /** Shown as the tooltip and used as the accessible name, so it says what the button does. */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  appearance?: "subtle" | "secondary";
}

/** A square icon-only button. Its label is both the tooltip (shown on hover and focus) and the accessible name. */
export function IconButton({
  icon,
  label,
  onClick,
  disabled = false,
  appearance = "subtle",
}: IconButtonProps) {
  return (
    <Tooltip content={label} relationship="label" withArrow>
      <Button
        className="icon-button"
        appearance={appearance}
        icon={icon}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      />
    </Tooltip>
  );
}
