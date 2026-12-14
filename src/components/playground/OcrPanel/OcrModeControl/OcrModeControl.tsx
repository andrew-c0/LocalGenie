import type { OcrMode, OcrModeOption } from "../../../../types";
import { OCR_MODE_LABEL } from "../../../../utils/ocrText";
import { SegmentedControl } from "../../../ui/SegmentedControl/SegmentedControl";

interface OcrModeControlProps {
  /** The modes the control offers: the model's own, or the defaults while no model is chosen. */
  choices: OcrModeOption[];
  mode: OcrMode;
  /** Off while a job runs, and when the model has only one way to read. */
  disabled: boolean;
  onModeChange: (mode: OcrMode) => void;
}

/** How to read the picture ("Read as"), a quick control in the composer's button row. Where OCR runs is in the selector. */
export function OcrModeControl({ choices, mode, disabled, onModeChange }: OcrModeControlProps) {
  return (
    <SegmentedControl
      aria-label={OCR_MODE_LABEL}
      options={choices.map((choice) => ({ value: choice.id, label: choice.label }))}
      value={mode}
      disabled={disabled}
      onChange={onModeChange}
    />
  );
}
