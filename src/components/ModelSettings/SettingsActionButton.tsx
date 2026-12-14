import { Button } from "@fluentui/react-components";
import type { SettingsButton } from "../../utils/settingsButtons";
import type { ActionState } from "./sections/types";

interface Props {
  button: SettingsButton;
  actions: ActionState;
}

/** A scan or cancel button. Cancel stays enabled while a scan runs; the others wait for it. */
export default function SettingsActionButton({ button, actions }: Props) {
  return (
    <Button
      appearance={button.appearance}
      disabled={button.action !== "cancelScan" && actions.blocked}
      onClick={actions.runAction[button.action]}
    >
      {button.label}
    </Button>
  );
}
