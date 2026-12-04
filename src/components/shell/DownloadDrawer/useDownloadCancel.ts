import { useCallback, useState } from "react";
import { cancelDownload } from "../../../services/download";

/** Cancels a running download from the drawer. `cancelling` holds the ids with a cancel request in flight. */
export function useDownloadCancel(): {
  cancelling: Set<string>;
  cancel: (id: string) => Promise<void>;
} {
  const [cancelling, setCancelling] = useState<Set<string>>(new Set());

  const cancel = useCallback(async (id: string) => {
    setCancelling((prev) => new Set(prev).add(id));
    try {
      await cancelDownload(id).catch(() => undefined);
    } finally {
      setCancelling((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, []);

  return { cancelling, cancel };
}
