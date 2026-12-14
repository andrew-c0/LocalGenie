import { StrengthField } from "../EditSettings/StrengthField";
import "./StrengthSetting.css";

interface StrengthSettingProps {
  value: number;
  onChange: (strength: number) => void;
}

/** The re-draw strength, sized to sit in the advanced settings row after the seed. */
export function StrengthSetting({ value, onChange }: StrengthSettingProps) {
  return (
    <div className="strength-setting">
      <StrengthField value={value} onChange={onChange} />
    </div>
  );
}
