import { ToggleButton } from "@fluentui/react-components";
import { SplitHorizontalRegular } from "@fluentui/react-icons";
import { COMPARE_LABEL } from "../../../utils/playgroundText";

interface CompareToggleProps {
  checked: boolean;
  onToggle: () => void;
}

/**
 * The Compare switch of a tool's button row. It shows the input and the result split by a divider. The tool shows it
 * only while a comparison can be made.
 */
export function CompareToggle({ checked, onToggle }: CompareToggleProps) {
  return (
    <ToggleButton
      appearance="secondary"
      icon={<SplitHorizontalRegular />}
      checked={checked}
      onClick={onToggle}
    >
      {COMPARE_LABEL}
    </ToggleButton>
  );
}
