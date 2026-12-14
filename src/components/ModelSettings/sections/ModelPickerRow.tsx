import { Dropdown, Field, Option } from "@fluentui/react-components";

interface Props {
  /** The downloaded models the dropdown lists. */
  modelNames: string[];
  /** The model shown and edited. */
  displayModel: string;
  onSelectModel: (name: string) => void;
}

/** The model picker. The scan buttons and the model's profile sit in the card below it. */
export default function ModelPickerRow({ modelNames, displayModel, onSelectModel }: Props) {
  return (
    <Field label="Model">
      <Dropdown
        className="model-settings__full-width"
        value={displayModel}
        selectedOptions={[displayModel]}
        onOptionSelect={(_, data) => {
          if (data.optionValue) onSelectModel(data.optionValue);
        }}
      >
        {modelNames.map((name) => (
          <Option key={name} value={name}>
            {name}
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}
