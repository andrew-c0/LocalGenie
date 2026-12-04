import { Button, Spinner } from "@fluentui/react-components";
import { ArrowResetRegular, SaveRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { allModelsStatus } from "../../../utils/settingsSaveStatus";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { SettingsSaveBar } from "../SettingsSaveBar/SettingsSaveBar";
import type { AllModelsDrafts } from "./useAllModelsDrafts";

interface Props {
  drafts: AllModelsDrafts;
}

/** The save bar of the All models view: what is unsaved, Reset to defaults (with a confirm) and Save. */
export default function AllModelsSaveBar({ drafts }: Props) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  return (
    <>
      <SettingsSaveBar status={allModelsStatus(drafts.unsavedLabels)}>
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
          title="Reset settings for all models"
          message="Memory, Conversation compaction and Dispatch sampling go back to their defaults in the form. Nothing is saved until you press Save."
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
