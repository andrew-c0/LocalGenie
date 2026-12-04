import { Slider } from "@fluentui/react-components";
import { Body } from "../Typography/Typography";
import "./CompactSlider.css";

interface CompactSliderProps {
  /** The accessible name of the slider, e.g. "Temperature". */
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  /** How the current value is written beside the slider. Defaults to two decimal places. */
  format?: (value: number) => string;
  disabled?: boolean;
  /** Fills its container instead of the fixed setting-row width (for panels and forms). */
  fill?: boolean;
  onChange: (value: number) => void;
}

function formatTwoDecimals(value: number): string {
  return value.toFixed(2);
}

/** A slider of fixed short length with its value written beside it, for a setting row. */
export function CompactSlider({
  label,
  min,
  max,
  step,
  value,
  format = formatTwoDecimals,
  disabled,
  fill,
  onChange,
}: CompactSliderProps) {
  return (
    <div className={fill ? "compact-slider compact-slider--fill" : "compact-slider"}>
      <Slider
        className="compact-slider__slider"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(_, data) => onChange(data.value)}
      />
      <div className="compact-slider__value">
        <Body align="end">{format(value)}</Body>
      </div>
    </div>
  );
}
