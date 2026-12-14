import { Dropdown, Option } from "@fluentui/react-components";
import { Flex } from "../Flex/Flex";
import { Body, Meta } from "../Typography/Typography";
import "../OptionDropdown/OptionDropdown.css";

interface MultiSelectOption {
  value: string;
  label: string;
  /** Optional supporting line under the label in the list. */
  description?: string;
}

interface MultiSelectDropdownProps {
  options: MultiSelectOption[];
  /** The picked values. A value with no option is kept but not shown. */
  selected: readonly string[];
  onChange: (values: string[]) => void;
  /** The accessible name of the field. */
  ariaLabel: string;
  placeholder?: string;
  /** Most values that can be picked. The others are disabled once it is reached. */
  max?: number;
  disabled?: boolean;
  /** Keeps the list inside its parent. Needed inside a popover, which would close on a click in a portal. */
  inlinePopup?: boolean;
}

/** A dropdown where several options can be picked. The field lists what is picked. */
export function MultiSelectDropdown({
  options,
  selected,
  onChange,
  ariaLabel,
  placeholder,
  max,
  disabled,
  inlinePopup,
}: MultiSelectDropdownProps) {
  const text = options
    .filter((option) => selected.includes(option.value))
    .map((option) => option.label)
    .join(", ");
  const atLimit = max !== undefined && selected.length >= max;

  return (
    <Flex direction="column" align="stretch">
      <Dropdown
        className="option-dropdown"
        multiselect
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={text}
        selectedOptions={[...selected]}
        disabled={disabled}
        inlinePopup={inlinePopup}
        onOptionSelect={(_, data) => onChange(data.selectedOptions)}
      >
        {options.map((option) => (
          <Option
            key={option.value}
            value={option.value}
            text={option.label}
            disabled={atLimit && !selected.includes(option.value)}
          >
            <Flex direction="column" gap="xxs">
              <Body className="option-dropdown__text">{option.label}</Body>
              {option.description && (
                <Meta className="option-dropdown__text">{option.description}</Meta>
              )}
            </Flex>
          </Option>
        ))}
      </Dropdown>
    </Flex>
  );
}
