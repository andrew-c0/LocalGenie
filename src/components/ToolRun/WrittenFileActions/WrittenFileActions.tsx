import { Button } from "@fluentui/react-components";
import { FolderOpenRegular, OpenRegular } from "@fluentui/react-icons";
import { revealWrittenFile } from "../../../services/tools";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { Flex } from "../../ui/Flex/Flex";
import { openWrittenFileOrToast } from "./openWrittenFileOrToast";

interface WrittenFileActionsProps {
  /** The path the write tool wrote. */
  path: string;
}

/** Two small actions under a successful write: open the file, or show it in Explorer. */
export function WrittenFileActions({ path }: WrittenFileActionsProps) {
  const showInFolder = () => {
    revealWrittenFile(path).catch((err: unknown) => {
      toast.error("Could not show the file", errorMessage(err, "The file could not be shown."));
    });
  };

  return (
    <Flex gap="xs" wrap>
      <Button
        size="small"
        appearance="subtle"
        icon={<OpenRegular />}
        onClick={() => void openWrittenFileOrToast(path)}
      >
        Open file
      </Button>
      <Button size="small" appearance="subtle" icon={<FolderOpenRegular />} onClick={showInFolder}>
        Show in folder
      </Button>
    </Flex>
  );
}
