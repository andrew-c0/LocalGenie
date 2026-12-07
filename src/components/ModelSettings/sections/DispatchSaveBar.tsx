import { Button, Spinner } from "@fluentui/react-components";
import { ArrowResetRegular, SaveRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { draftsStatus } from "../../../utils/settingsSaveStatus";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { SettingsSaveBar } from "../SettingsSaveBar/SettingsSaveBar";
import type { DispatchDrafts } from "./useDispatchDrafts";

interface Props {
  drafts: DispatchDrafts;
}

/** The save bar of the Dispatch view: what is unsaved, Reset to defaults (with a confirm) and Save. */
export default function DispatchSaveBar({ drafts }: Props) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  return (
    <>
      <SettingsSaveBar status={draftsStatus(drafts.unsavedLabels)}>
        <Button
          appearance="secondary"
          icon={<ArrowResetRegular />}
          disabled={drafts.saving}
          onClick={() => setConfirmingReset(true)}
        >
          Reset to defaults
        </Button>
        <Button
          appearance="primary"
          icon={drafts.saving ? <Spinner size="tiny" /> : <SaveRegular />}
          disabled={!drafts.canSave}
          onClick={() => void drafts.save()}
        >
          {drafts.saving ? "Saving…" : "Save"}
        </Button>
      </SettingsSaveBar>

      {confirmingReset && (
        <ConfirmDialog
          title="Reset Dispatch settings"
          message="Dispatch sampling and the Dispatch context window go back to their defaults in the form. Nothing is saved until you press Save. Dispatch skills are not affected: they save as you change them."
          confirmLabel="Reset"
          onConfirm={() => {
            setConfirmingReset(false);
            drafts.resetToDefaults();
          }}
          onCancel={() => setConfirmingReset(false)}
        />
      )}
    </>
  );
}
