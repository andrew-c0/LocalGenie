import { Button } from "@fluentui/react-components";
import { BlockedReasonButton } from "../BlockedReasonButton/BlockedReasonButton";

interface RunButtonProps {
  /** "Generate", "Upscale" and so on. */
  label: string;
  /** Why the run is off. Null when it can run. Shown as the button's tooltip. */
  blockedReason: string | null;
  /** A job runs: the same button becomes Cancel. */
  running: boolean;
  onRun: () => void;
  onCancel: () => void;
}

/**
 * The primary action at the end of a tool's button row. It holds its place while a job runs, when it becomes Cancel.
 */
export function RunButton({ label, blockedReason, running, onRun, onCancel }: RunButtonProps) {
  if (running) {
    return (
      <Button appearance="secondary" onClick={onCancel}>
        Cancel
      </Button>
    );
  }
  return <BlockedReasonButton label={label} blockedReason={blockedReason} onClick={onRun} />;
}
