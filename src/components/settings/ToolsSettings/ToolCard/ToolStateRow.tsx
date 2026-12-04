import {
  TOOL_STATE_LABEL,
  TOOL_STATE_SHORT_LABEL,
  type ToolState,
} from "../../../../utils/toolAccess";
import { Flex } from "../../../ui/Flex/Flex";
import { HelpLabel } from "../../../ui/HelpLabel/HelpLabel";
import { SegmentedControl } from "../../../ui/SegmentedControl/SegmentedControl";

interface ToolStateRowProps {
  /** The row's name, "Chat" or "Dispatch". */
  label: string;
  /** The name the radio group announces, for example "Chat access to Read file". */
  ariaLabel: string;
  /** The explanation behind the info icon beside the name. */
  help: string;
  /** The states this tool offers, in order. */
  choices: readonly ToolState[];
  value: ToolState;
  disabled: boolean;
  onChange: (state: ToolState) => void;
}

/** One line of a tool's card: its name with an info icon, and the Off / Ask / On group for it. */
export function ToolStateRow({
  label,
  ariaLabel,
  help,
  choices,
  value,
  disabled,
  onChange,
}: ToolStateRowProps) {
  const options = choices.map((choice) => ({
    value: choice,
    label: TOOL_STATE_SHORT_LABEL[choice],
    title: TOOL_STATE_LABEL[choice],
  }));

  return (
    <Flex align="center" justify="between" gap="s" wrap className="tool-card__state-row">
      <HelpLabel label={label} help={help} />
      <SegmentedControl
        options={options}
        value={value}
        onChange={onChange}
        aria-label={ariaLabel}
        disabled={disabled}
      />
    </Flex>
  );
}
