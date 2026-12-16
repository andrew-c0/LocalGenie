import type { KeyboardEvent, ReactNode } from "react";
import { useRef } from "react";
import { nextSegmentIndex, tabStopIndex } from "./segmentNavigation";
import "./SegmentedControl.css";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  /** The tooltip of the button, for a longer name than the label. */
  title?: string;
  /** This choice is not available. The arrow keys skip it. */
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  "aria-label": string;
  disabled?: boolean;
}

/**
 * A compact group of joined buttons where one value is picked. It is a radio group: the arrow keys move
 * the focus between the buttons, Enter or Space picks the focused one, and Tab leaves the group.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  "aria-label": ariaLabel,
  disabled = false,
}: SegmentedControlProps<T>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.map((option) => !disabled && !option.disabled);
  const tabStop = tabStopIndex(
    options.map((option) => option.value),
    value,
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = nextSegmentIndex(index, event.key, enabled);
    if (next === null) return;
    event.preventDefault();
    buttons.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className="segmented-control"
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: the joined buttons must look like one control, and a native radio cannot be joined without hiding it; the ARIA radio pattern on buttons is the accessible form
          <button
            key={option.value}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={index === tabStop ? 0 : -1}
            disabled={!enabled[index]}
            title={option.title}
            className="segmented-control__option"
            onClick={() => {
              if (!selected) onChange(option.value);
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
