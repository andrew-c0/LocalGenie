import { Fragment, type ReactNode } from "react";
import { Flex } from "../../../ui/Flex/Flex";
import { RetryBlock } from "../../../ui/RetryBlock/RetryBlock";
import { SkeletonRows } from "../../../ui/Skeletons/SkeletonRows";
import { StateBlock } from "../../../ui/StateBlock/StateBlock";

interface ModelBrowseResultsProps<T> {
  /** The rows to show, in order. */
  items: T[];
  rowKey: (item: T) => string;
  renderRow: (item: T) => ReactNode;
  /** The first read is running: a skeleton stands for the rows. */
  isLoading: boolean;
  /** The first read failed. Its Try again block stands alone when no row is shown, and compact above the rows otherwise. */
  error: string | null;
  /** The service the rows come from, named in a failure. */
  subject: string;
  onRetry: () => void;
  /** Shown when there are no rows and no error. */
  emptyMessage: string;
  /** More rows are being read: a skeleton stands at the end. */
  isFetchingMore?: boolean;
}

/**
 * The results area of a model browse list: a skeleton while the first read runs, the Try again block for a failed
 * read (never beside the empty text), the rows, and a skeleton while more rows come.
 */
export function ModelBrowseResults<T>({
  items,
  rowKey,
  renderRow,
  isLoading,
  error,
  subject,
  onRetry,
  emptyMessage,
  isFetchingMore = false,
}: ModelBrowseResultsProps<T>) {
  if (isLoading) return <SkeletonRows count={8} variant="row" />;
  if (error && items.length === 0) {
    return <RetryBlock error={error} subject={subject} onRetry={onRetry} />;
  }
  if (items.length === 0) return <StateBlock icon="🔍" message={emptyMessage} />;

  return (
    <Flex direction="column" gap="s">
      {error && <RetryBlock compact error={error} subject={subject} onRetry={onRetry} />}
      {items.map((item) => (
        <Fragment key={rowKey(item)}>{renderRow(item)}</Fragment>
      ))}
      {isFetchingMore && <SkeletonRows count={3} variant="row" />}
    </Flex>
  );
}
