import { OptionDropdown } from "../../ui/OptionDropdown/OptionDropdown";
import { modelPickerNames } from "./modelPickerNames";

interface Props {
  /** The downloaded models the dropdown lists. */
  modelNames: string[];
  /** The model shown and edited. */
  displayModel: string;
  onSelectModel: (name: string) => void;
}

/** The model picker dropdown of the per-model settings (a dropdown, not the selector's list row). The scan buttons and the model's profile sit in the card below it. */
export default function ModelPickerDropdown({ modelNames, displayModel, onSelectModel }: Props) {
  const options = modelPickerNames(modelNames, displayModel).map((name) => ({
    value: name,
    label: name,
  }));

  return (
    <OptionDropdown
      label="Model"
      fullWidth
      options={options}
      value={displayModel || null}
      onChange={onSelectModel}
    />
  );
}
