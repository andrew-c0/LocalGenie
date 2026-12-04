import { Button } from "@fluentui/react-components";
import { ArrowClockwiseRegular } from "@fluentui/react-icons";
import { useAsyncData } from "../../../hooks/useAsyncData";
import { getStorageUsage, openStorageFolder } from "../../../services/storage";
import { errorMessage } from "../../../utils/errorMessage";
import { buildStorageView, type StorageRowView } from "../../../utils/storageUsage";
import { toast } from "../../../utils/toast";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SettingGroup } from "../../ui/SettingGroup/SettingGroup";
import { SkeletonRows } from "../../ui/Skeletons/SkeletonRows";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import { StorageRows } from "./StorageRows";

const STORAGE_KEY = "storage";

/**
 * Settings > Application & Runtime > Data: what LocalGenie keeps on this device, grouped by what the
 * uninstaller removes. Each row opens its folder. The data is read from the backend, so a failure
 * shows a retry rather than an empty list.
 */
export default function StorageGroup() {
  const storage = useAsyncData(STORAGE_KEY, () => getStorageUsage());
  const view =
    storage.status === "ready" && storage.data ? buildStorageView(storage.data.items) : null;

  const handleOpen = (row: StorageRowView) => {
    openStorageFolder(row.id).catch((err: unknown) => {
      toast.error(`Could not open ${row.label}`, errorMessage(err));
    });
  };

  const footer = (
    <Flex align="center" gap="m" wrap>
      {view && (
        <Flex align="center" gap="xs">
          <Meta>Total</Meta>
          <BodyStrong>{view.total}</BodyStrong>
        </Flex>
      )}
      <Button
        size="small"
        appearance="secondary"
        icon={<ArrowClockwiseRegular />}
        onClick={storage.retry}
        disabled={storage.status === "loading"}
      >
        Refresh
      </Button>
    </Flex>
  );

  return (
    <SettingGroup
      title="Data"
      description="What LocalGenie keeps on this device, and what the uninstaller removes."
      footer={footer}
    >
      {storage.status === "loading" && <SkeletonRows count={4} />}
      {storage.status === "error" && (
        <RetryBlock
          compact
          error={storage.error}
          subject="LocalGenie storage"
          lead="Could not read storage usage."
          onRetry={storage.retry}
        />
      )}
      {view && <StorageRows groups={view.groups} onOpen={handleOpen} />}
    </SettingGroup>
  );
}
