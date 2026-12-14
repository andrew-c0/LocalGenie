import { Button, Tooltip } from "@fluentui/react-components";
import type { ReactElement } from "react";
import { LockedTooltip } from "../LockedTooltip/LockedTooltip";

export interface ModelPrimaryActionProps {
  label: string;
  icon?: ReactElement;
  onClick: () => void;
  /** Why the action is off, or null when it can be used. The reason is the button's tooltip. */
  blockedReason?: string | null;
  /** A square button with only the icon, for lists; the label is its tooltip and accessible name. */
  iconOnly?: boolean;
}

/** The main action of a model (Load & Chat, Download, Open in a tool). Off with its reason when it cannot run. */
export function ModelPrimaryAction({
  label,
  icon,
  onClick,
  blockedReason = null,
  iconOnly = false,
}: ModelPrimaryActionProps) {
  const button = (
    <Button
      appearance={iconOnly ? "subtle" : "primary"}
      icon={icon}
      aria-label={iconOnly ? label : undefined}
      disabled={blockedReason !== null}
      onClick={onClick}
    >
      {iconOnly ? undefined : label}
    </Button>
  );
  if (iconOnly && blockedReason === null) {
    return (
      <Tooltip content={label} relationship="label">
        {button}
      </Tooltip>
    );
  }
  return <LockedTooltip reason={blockedReason}>{button}</LockedTooltip>;
}
