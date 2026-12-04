import { Field } from "@fluentui/react-components";
import { STRENGTH_MAX, STRENGTH_MIN, STRENGTH_STEP } from "../../../../utils/imageToImage";
import { STRENGTH_HELP, STRENGTH_LABEL } from "../../../../utils/imageToImageText";
import { CompactSlider } from "../../../ui/CompactSlider/CompactSlider";
import { HelpLabel } from "../../../ui/HelpLabel/HelpLabel";

interface StrengthFieldProps {
  value: number;
  onChange: (value: number) => void;
}

/** How far a re-draw model moves away from the input picture, as a slider with its value beside it. */
export function StrengthField({ value, onChange }: StrengthFieldProps) {
  return (
    <Field label={<HelpLabel label={STRENGTH_LABEL} help={STRENGTH_HELP} />}>
      <CompactSlider
        fill
        label={STRENGTH_LABEL}
        min={STRENGTH_MIN}
        max={STRENGTH_MAX}
        step={STRENGTH_STEP}
        value={value}
        onChange={onChange}
      />
    </Field>
  );
}
