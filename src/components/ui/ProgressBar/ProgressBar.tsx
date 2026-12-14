import type { ProgressBarProps } from "@fluentui/react-components";
import { ProgressBar as FluentProgressBar } from "@fluentui/react-components";

export type ProgressTone = "cyan" | "purple" | "green";

const PROGRESS_COLOR: Record<ProgressTone, NonNullable<ProgressBarProps["color"]>> = {
  cyan: "brand",
  purple: "brand",
  green: "success",
};

interface ProgressBarBodyProps {
  /** 0–100, clamped. Null draws an indeterminate bar, for work with no known length. */
  value: number | null;
  color?: ProgressTone;
  /** The bar's accessible name, when it stands for something the screen does not label. */
  label?: string;
  /** What the bar says its value is, read instead of the bare percentage. */
  valueText?: string;
}

/** Progress bar; `value` is 0–100 and is clamped. Null draws an indeterminate bar, for work with no known length. */
export function ProgressBar({ value, color, label, valueText }: ProgressBarBodyProps) {
  const fraction = value === null ? undefined : Math.max(0, Math.min(100, value)) / 100;
  return (
    <FluentProgressBar
      value={fraction}
      color={color ? PROGRESS_COLOR[color] : undefined}
      aria-label={label}
      aria-valuetext={valueText}
    />
  );
}
