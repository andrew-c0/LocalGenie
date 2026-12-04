import { Button, Tooltip } from "@fluentui/react-components";
import { InfoRegular } from "@fluentui/react-icons";
import type { ReactElement } from "react";

interface RuntimeInfoButtonProps {
  /** Names the runtime for screen readers, for example "Details for GenieX CLI". */
  label: string;
  /** The lines shown in the tooltip, as one element. */
  children: ReactElement;
}

/** The info button on a runtime row: its latest release and source sit in a tooltip, not on the row. */
export default function RuntimeInfoButton({ label, children }: RuntimeInfoButtonProps) {
  return (
    <Tooltip content={children} relationship="description">
      <Button appearance="subtle" icon={<InfoRegular />} aria-label={label} />
    </Tooltip>
  );
}
