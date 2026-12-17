import { useCallback, useEffect, useState } from "react";
import { listPlaygroundDownloads, PLAYGROUND_DOWNLOAD_DONE_EVENT } from "../services/playground";
import {
  afterPlaygroundDownloadsRead,
  LOADING_PLAYGROUND_DOWNLOADS,
  type PlaygroundDownloadsState,
} from "../utils/playgroundDownloadRecords";
import { useTauriEvent } from "./index";

/**
 * The Playground models the app downloaded. Read on mount, and read again when a Playground download finishes, so an
 * open Overview shows it without a reload. A refresh does not blank the list while it runs.
 */
export function usePlaygroundDownloads(): PlaygroundDownloadsState {
  const [state, setState] = useState<PlaygroundDownloadsState>(LOADING_PLAYGROUND_DOWNLOADS);

  const read = useCallback(() => {
    listPlaygroundDownloads().then(
      (records) =>
        setState((previous) => afterPlaygroundDownloadsRead(previous, { ok: true, records })),
      (error: unknown) =>
        setState((previous) => afterPlaygroundDownloadsRead(previous, { ok: false, error })),
    );
  }, []);

  useEffect(() => {
    read();
  }, [read]);

  useTauriEvent<unknown>(PLAYGROUND_DOWNLOAD_DONE_EVENT, read);
  return state;
}
