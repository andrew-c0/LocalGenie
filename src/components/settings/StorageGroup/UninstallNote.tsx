import { Flex } from "../../ui/Flex/Flex";
import { InfoTooltip } from "../../ui/InfoTooltip/InfoTooltip";
import { Meta } from "../../ui/Typography/Typography";

interface UninstallNoteProps {
  /** What uninstalling removes and keeps, from `uninstallNote`. Shown from the info icon. */
  note: string;
}

/** The small line under the legend, with the info icon that says what uninstalling does to each location. */
export function UninstallNote({ note }: UninstallNoteProps) {
  return (
    <Flex align="center" gap="xs">
      <Meta>On app uninstall</Meta>
      <InfoTooltip label="About uninstalling" help={note} />
    </Flex>
  );
}
