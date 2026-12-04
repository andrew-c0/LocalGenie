import { MessageBar, MessageBarBody, Spinner } from "@fluentui/react-components";
import { Flex } from "../../ui/Flex/Flex";
import { ProgressBar } from "../../ui/ProgressBar/ProgressBar";
import { Body } from "../../ui/Typography/Typography";
import type { CapabilityScanState } from "../useCapabilityScan";

interface Props {
  scan: CapabilityScanState;
}

/** The scan's progress and errors. The model's scan status line sits in the summary above. */
export default function ScanSection({ scan }: Props) {
  if (scan.error) {
    return (
      <MessageBar intent="error">
        <MessageBarBody>{scan.error}</MessageBarBody>
      </MessageBar>
    );
  }
  if (scan.phase === "loading") {
    return <Spinner size="tiny" label="Loading the model with the scan setup…" />;
  }
  if (scan.phase === "scanning") {
    return scan.progress ? (
      <Flex direction="column" gap="xs">
        <ProgressBar value={(scan.progress.index / scan.progress.total) * 100} />
        <Body>
          Testing {scan.progress.key} ({scan.progress.index + 1} of {scan.progress.total})
        </Body>
      </Flex>
    ) : (
      <Spinner size="tiny" label="Starting the scan…" />
    );
  }
  return null;
}
