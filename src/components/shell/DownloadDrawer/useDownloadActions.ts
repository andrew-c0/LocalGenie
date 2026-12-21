import { useCallback, useState } from "react";
import { cancelDownload, discardDownload } from "../../../services/download";
import { type DownloadItem, useDownloadStore } from "../../../stores/downloadStore";
import {
  discardNeedsConfirm,
  discardOrderOf,
  hasFilesToDiscard,
} from "../../../utils/downloadDiscard";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";

export interface DownloadActions {
  /** Ids with a pause or delete request in flight. */
  busy: Set<string>;
  /** The entry whose files a confirmation dialog asks about, or null. */
  pendingDiscard: DownloadItem | null;
  /** Pause a running download. Its partial files stay, so it resumes later. */
  pause: (item: DownloadItem) => void;
  /** Cancel: stop the entry and delete its files. Asks first when the files are large. */
  discard: (item: DownloadItem) => void;
  /** Remove from list. Deletes the files of an entry that has any, then drops the entry. */
  remove: (item: DownloadItem) => void;
  /** The confirmation dialog's Delete: runs the pending deletion. */
  confirmDiscard: () => void;
  /** The confirmation dialog's Keep: drops the pending deletion. */
  dismissDiscard: () => void;
}

/**
 * The drawer's actions on one download: pause it, delete it (Cancel, or Remove from list on an entry with
 * files), and the confirmation that guards a large deletion. A failed backend call is shown as a toast.
 */
export function useDownloadActions(): DownloadActions {
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [pendingDiscard, setPendingDiscard] = useState<DownloadItem | null>(null);

  const setBusyFor = useCallback((id: string, on: boolean) => {
    setBusy((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  /** Stop the backend run, or drop the entry and delete its files, in the order `discardOrderOf` gives. */
  const deleteFiles = useCallback(
    async (item: DownloadItem) => {
      const store = useDownloadStore.getState();
      if (discardOrderOf(item) === "drop-then-delete") {
        // No run to stop: the entry goes first, so no queue run or retry can start it during the delete.
        store.remove(item.id);
        try {
          await discardDownload(item.id);
        } catch (err) {
          toast.error(
            "Could not delete the download files",
            `${item.label}: ${errorMessage(err)}. Its files may still be in Downloads.`,
          );
        }
        return;
      }
      setBusyFor(item.id, true);
      try {
        await discardDownload(item.id);
        store.remove(item.id);
      } catch (err) {
        toast.error("Could not cancel the download", `${item.label}: ${errorMessage(err)}`);
      } finally {
        setBusyFor(item.id, false);
      }
    },
    [setBusyFor],
  );

  const pause = useCallback(
    async (item: DownloadItem) => {
      setBusyFor(item.id, true);
      try {
        await cancelDownload(item.id);
      } catch (err) {
        toast.error("Could not pause the download", `${item.label}: ${errorMessage(err)}`);
      } finally {
        setBusyFor(item.id, false);
      }
    },
    [setBusyFor],
  );

  const discard = useCallback(
    (item: DownloadItem) => {
      if (discardNeedsConfirm(item)) setPendingDiscard(item);
      else void deleteFiles(item);
    },
    [deleteFiles],
  );

  const remove = useCallback(
    (item: DownloadItem) => {
      if (hasFilesToDiscard(item)) discard(item);
      else useDownloadStore.getState().remove(item.id);
    },
    [discard],
  );

  const confirmDiscard = useCallback(() => {
    const pending = pendingDiscard;
    setPendingDiscard(null);
    if (!pending) return;
    // Read the entry again: it may have finished or been removed while the dialog was open.
    const current = useDownloadStore.getState().downloads.find((d) => d.id === pending.id);
    if (current) void deleteFiles(current);
  }, [pendingDiscard, deleteFiles]);

  const dismissDiscard = useCallback(() => setPendingDiscard(null), []);

  return { busy, pendingDiscard, pause, discard, remove, confirmDiscard, dismissDiscard };
}
