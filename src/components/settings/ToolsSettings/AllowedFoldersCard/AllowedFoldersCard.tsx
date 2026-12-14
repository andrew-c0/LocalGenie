import { Button } from "@fluentui/react-components";
import { FolderOpenRegular } from "@fluentui/react-icons";
import { useState } from "react";
import * as systemService from "../../../../services/system";
import { useToolStore } from "../../../../stores/toolStore";
import { toast } from "../../../../utils/toast";
import { ConfirmDialog } from "../../../ui/ConfirmDialog/ConfirmDialog";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";

/**
 * The folders the file tools may read, as rows under Files. A folder is chosen in the folder
 * dialog. Removing a folder asks first; it only changes the list, and no file is touched.
 */
export function AllowedFoldersCard() {
  const folders = useToolStore((s) => s.allowedFolders);
  const addFolder = useToolStore((s) => s.addFolder);
  const removeFolder = useToolStore((s) => s.removeFolder);
  const [removing, setRemoving] = useState<string | null>(null);

  const handleChoose = async () => {
    try {
      const path = await systemService.pickFolder();
      if (path) await addFolder(path);
    } catch (err) {
      toast.error("Could not open the folder dialog", String(err));
    }
  };

  return (
    <>
      <SettingsRowCard
        title="Allowed folders"
        help="File tools read, and Write file writes, only inside these folders."
      >
        <Button
          appearance="primary"
          icon={<FolderOpenRegular />}
          onClick={() => void handleChoose()}
        >
          Choose folder…
        </Button>
      </SettingsRowCard>

      {folders.length === 0 && (
        <SettingsRowCard
          title="No folders allowed yet."
          description="File tools cannot read or write anything."
        />
      )}
      {folders.map((folder) => (
        <SettingsRowCard key={folder} title={folder}>
          <Button
            appearance="secondary"
            aria-label={`Remove ${folder}`}
            onClick={() => setRemoving(folder)}
          >
            Remove
          </Button>
        </SettingsRowCard>
      ))}

      {removing && (
        <ConfirmDialog
          title="Remove this folder?"
          message={`${removing} is no longer allowed. The file tools cannot read or write in it. No file is touched.`}
          confirmLabel="Remove"
          onConfirm={() => {
            setRemoving(null);
            void removeFolder(removing);
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}
