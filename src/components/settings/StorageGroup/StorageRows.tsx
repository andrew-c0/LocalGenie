import { Button } from "@fluentui/react-components";
import { FolderOpenRegular } from "@fluentui/react-icons";
import type { buildStorageView, StorageRowView } from "../../../utils/storageUsage";
import { Flex } from "../../ui/Flex/Flex";
import { SettingRow } from "../../ui/SettingRow/SettingRow";
import { Body, BodyStrong } from "../../ui/Typography/Typography";
import "./StorageGroup.css";

interface StorageRowsProps {
  groups: ReturnType<typeof buildStorageView>["groups"];
  onOpen: (row: StorageRowView) => void;
}

/** Each uninstall group as a small sub-heading over its rows: the size, and a button that opens the folder. */
export function StorageRows({ groups, onOpen }: StorageRowsProps) {
  return (
    <Flex direction="column" gap="m">
      {groups.map((group) => (
        <Flex key={group.policy} direction="column" gap="s">
          <BodyStrong>{group.title}</BodyStrong>
          {group.rows.map((row) => (
            <SettingRow key={row.id} label={row.label} help={row.description}>
              <Flex align="center" gap="s">
                <Body className="storage-group__size">{row.size}</Body>
                <Button
                  size="small"
                  appearance="secondary"
                  icon={<FolderOpenRegular />}
                  onClick={() => onOpen(row)}
                  title={row.path}
                >
                  Open folder
                </Button>
              </Flex>
            </SettingRow>
          ))}
        </Flex>
      ))}
    </Flex>
  );
}
