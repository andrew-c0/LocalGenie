import { Button, Spinner } from "@fluentui/react-components";
import { dispatchLoadStateOf } from "../../../utils/dispatchLoad";
import { errorMessage } from "../../../utils/errorMessage";
import { ErrorBanner } from "../ErrorBanner/ErrorBanner";
import { Flex } from "../Flex/Flex";
import { Meta } from "../Typography/Typography";

interface LocalLoadStatusProps {
  loaded: boolean;
  /** The first-load failure, as the raw error. Null when the read has not failed. */
  loadError: unknown;
  /** Reads the list again. */
  onRetry: () => void;
  /** Shown while the read runs, for example "Loading schedules…". */
  loadingText: string;
  /** Shown before the reason when the read failed, for example "Could not load the schedules.". */
  failedText: string;
}

/**
 * A list stored on this device while it is not loaded: a spinner while the read runs, or the failure with a Try again
 * button. Renders nothing once the list is loaded. Local data has no skeleton and no automatic retry.
 */
export function LocalLoadStatus({
  loaded,
  loadError,
  onRetry,
  loadingText,
  failedText,
}: LocalLoadStatusProps) {
  switch (dispatchLoadStateOf(loaded, loadError)) {
    case "ready":
      return null;
    case "failed":
      return (
        <Flex direction="column" gap="s">
          <ErrorBanner message={`${failedText} ${errorMessage(loadError)}`} />
          <Button appearance="secondary" onClick={onRetry}>
            Try again
          </Button>
        </Flex>
      );
    case "loading":
      return (
        <Flex align="center" gap="s">
          <Spinner size="tiny" />
          <Meta>{loadingText}</Meta>
        </Flex>
      );
  }
}
