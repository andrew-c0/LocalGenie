import { Button, Spinner } from "@fluentui/react-components";
import { RetryBlock } from "../../../ui/RetryBlock/RetryBlock";
import "./ModelBrowseLoadMore.css";

interface ModelBrowseLoadMoreProps {
  /** More rows can be read. Nothing shows when there are none. */
  hasMore: boolean;
  /** Reading more rows is running. */
  isBusy: boolean;
  /** Why the next rows did not come, or null. The rows on screen stay. */
  error: string | null;
  subject: string;
  onLoadMore: () => void;
  onRetry: () => void;
}

/** The footer of a model browse list: Load more, or a compact Try again when the next rows failed. */
export function ModelBrowseLoadMore({
  hasMore,
  isBusy,
  error,
  subject,
  onLoadMore,
  onRetry,
}: ModelBrowseLoadMoreProps) {
  if (!hasMore) return null;
  return (
    <div className="model-browse-load-more">
      {error ? (
        <RetryBlock compact error={error} subject={subject} onRetry={onRetry} />
      ) : (
        <Button appearance="secondary" disabled={isBusy} onClick={onLoadMore}>
          {isBusy ? <Spinner size="tiny" /> : "Load more"}
        </Button>
      )}
    </div>
  );
}
