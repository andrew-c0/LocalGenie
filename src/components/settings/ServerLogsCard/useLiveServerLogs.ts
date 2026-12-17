import { useCallback, useEffect, useRef, useState } from "react";
import { useTauriEvent } from "../../../hooks";
import type { LoadStatus } from "../../../hooks/useAsyncData";
import * as geniex from "../../../services/geniex";
import type { ServerLogLine } from "../../../types";
import { mergeLiveLines } from "../../../utils/serverLogLines";

interface LiveLogsState {
  /** Counts retries; a change runs the backlog load again. */
  attempt: number;
  status: LoadStatus;
  lines: ServerLogLine[];
  error: unknown;
}

interface LiveServerLogs {
  status: LoadStatus;
  /** The backlog and the lines that arrived since, oldest first. */
  lines: ServerLogLine[];
  /** The raw error of a failed backlog load. */
  error: unknown;
  retry: () => void;
  /** Deletes the live view and all stored history on the backend. Rejects with the backend's message. */
  clear: () => Promise<void>;
}

/** Live lines reach the view at most this often, so a burst of output renders once instead of once per line. */
const LIVE_FLUSH_MS = 200;

/**
 * The live view of `geniex serve` output: the backlog from the backend, then each `server-log` event as it arrives.
 * A line that arrives while the backlog loads is kept, and the two are merged without repeats.
 */
export function useLiveServerLogs(): LiveServerLogs {
  const [state, setState] = useState<LiveLogsState>({
    attempt: 0,
    status: "loading",
    lines: [],
    error: null,
  });
  const { attempt } = state;

  useEffect(() => {
    // A result from an earlier attempt (one a retry has since replaced) is dropped, so it cannot overwrite the newer load.
    const isCurrent = (prev: LiveLogsState) => prev.attempt === attempt;
    geniex.getServerLogs().then(
      (backlog) =>
        setState((prev) =>
          isCurrent(prev)
            ? { ...prev, status: "ready", lines: mergeLiveLines(backlog, prev.lines), error: null }
            : prev,
        ),
      (error: unknown) =>
        setState((prev) => (isCurrent(prev) ? { ...prev, status: "error", error } : prev)),
    );
  }, [attempt]);

  // Lines that arrived since the last flush. They wait here, not in state, so each burst is one render.
  const pendingLines = useRef<ServerLogLine[]>([]);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flushPendingLines = useCallback(() => {
    flushTimer.current = undefined;
    const batch = pendingLines.current;
    if (batch.length === 0) return;
    pendingLines.current = [];
    setState((prev) => ({ ...prev, lines: mergeLiveLines(prev.lines, batch) }));
  }, []);

  useEffect(
    () => () => {
      if (flushTimer.current !== undefined) clearTimeout(flushTimer.current);
    },
    [],
  );

  useTauriEvent<ServerLogLine>("server-log", (line) => {
    pendingLines.current.push(line);
    flushTimer.current ??= setTimeout(flushPendingLines, LIVE_FLUSH_MS);
  });

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, attempt: prev.attempt + 1, status: "loading", error: null }));
  }, []);

  const clear = useCallback(async () => {
    await geniex.clearServerLogs();
    // Lines still waiting for a flush belong to the history just deleted.
    pendingLines.current = [];
    if (flushTimer.current !== undefined) clearTimeout(flushTimer.current);
    flushTimer.current = undefined;
    setState((prev) => ({ ...prev, status: "ready", lines: [], error: null }));
  }, []);

  return { status: state.status, lines: state.lines, error: state.error, retry, clear };
}
