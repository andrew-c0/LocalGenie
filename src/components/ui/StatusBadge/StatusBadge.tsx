import type { BadgeProps } from "@fluentui/react-components";
import { Badge } from "@fluentui/react-components";
import type { ReactNode } from "react";
import type { StatusTone } from "../../../types";

const BADGE_COLOR: Record<StatusTone, NonNullable<BadgeProps["color"]>> = {
  default: "subtle",
  blue: "informative",
  cyan: "brand",
  purple: "brand",
  green: "success",
  red: "danger",
  amber: "warning",
};

/** Small status pill. */
export function StatusBadge({
  tone = "default",
  children,
}: {
  tone?: StatusTone;
  children: ReactNode;
}) {
  return (
    <Badge appearance="tint" color={BADGE_COLOR[tone]}>
      {children}
    </Badge>
  );
}
