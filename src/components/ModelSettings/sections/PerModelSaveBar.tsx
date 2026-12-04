import { Button } from "@fluentui/react-components";
import { useState } from "react";
import type { SettingsButton } from "../../../utils/settingsButtons";
import { perModelStatus } from "../../../utils/settingsSaveStatus";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import SettingsActionButton from "../SettingsActionButton";
import { SettingsSaveBar } from "../SettingsSaveBar/SettingsSaveBar";
import type { ActionState } from "./types";

interface Props {
  /** The model whose settings the bar saves. */
  modelName: string;
  /** The edits differ from the saved settings. */
  dirty: boolean;
  /** Save and, when offered, Save & load. */
  saveButtons: SettingsButton[];
  actions: ActionState;
  /** Deletes the model's saved settings and puts the form back to the defaults. */
  onReset: () => void;
}

/** The save bar of the Per model view: the model's saved state, Reset to defaults (with a confirm), and the save buttons. */
export default function PerModelSaveBar({
  modelName,
  dirty,
  saveButtons,
  actions,
  onReset,
}: Props) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  return (
    <>
      <SettingsSaveBar status={perModelStatus(modelName, dirty)}>
        {saveButtons.map((button) => (
          <SettingsActionButton key={button.action} button={button} actions={actions} />
        ))}
        <Button
          appearance="secondary"
          disabled={actions.blocked}
          onClick={() => setConfirmingReset(true)}
        >
          Reset to defaults
        </Button>
      </SettingsSaveBar>

      {confirmingReset && (
        <ConfirmDialog
          title="Reset model settings"
          message={
            <>
              Delete the saved settings for <strong>{modelName}</strong> and restore the defaults?
              This cannot be undone.
            </>
          }
          confirmLabel="Reset"
          onConfirm={() => {
            setConfirmingReset(false);
            onReset();
          }}
          onCancel={() => setConfirmingReset(false)}
        />
      )}
    </>
  );
}
