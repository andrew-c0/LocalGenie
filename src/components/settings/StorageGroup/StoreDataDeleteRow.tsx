import { Button } from "@fluentui/react-components";
import { DeleteRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { deleteStoreData } from "../../../services/storage";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../ui/Flex/Flex";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { Body } from "../../ui/Typography/Typography";
import "./StoreDataDeleteRow.css";

/**
 * Store builds only: the "Delete app data" row. It asks first and says exactly what goes and what stays. When the
 * deletion runs, the backend closes the app, so a failure is the only outcome shown here.
 */
export function StoreDataDeleteRow() {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const runDelete = () => {
    setConfirming(false);
    setDeleting(true);
    void deleteStoreData().catch((err: unknown) => {
      setDeleting(false);
      toast.error("Could not delete the app data", errorMessage(err));
    });
  };

  return (
    <>
      <SettingsRowCard
        title="Delete app data"
        description="Removes LocalGenie's data and closes the app. To remove the GenieX CLI and models too, remove them first from Runtimes and Models."
        icon={<DeleteRegular />}
      >
        <Button
          appearance="secondary"
          className="store-data-delete__button"
          disabled={deleting}
          onClick={() => setConfirming(true)}
        >
          Delete app data
        </Button>
      </SettingsRowCard>

      {confirming && (
        <ConfirmDialog
          title="Delete LocalGenie's app data?"
          message={
            <Flex direction="column" gap="s">
              <Body>
                This deletes the data LocalGenie keeps in its app data folder: conversations,
                Dispatch tasks and schedules, settings, benchmark results, downloaded runtimes and
                logs.
              </Body>
              <Body>
                It does not delete the GenieX CLI, your downloaded models, the files in Pictures and
                Music, or anything in Downloads.
              </Body>
              <Body>LocalGenie closes when the deletion is done. This cannot be undone.</Body>
            </Flex>
          }
          confirmLabel="Delete and close"
          onConfirm={runDelete}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}
