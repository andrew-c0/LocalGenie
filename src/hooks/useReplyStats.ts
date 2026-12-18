import { useEffect, useMemo, useState } from "react";
import { loadReplyStats } from "../services/database";
import { useChatStore } from "../stores/chatStore";
import type { ReplyStat } from "../types";
import { replyStatsOfSessions } from "../utils/replyStats";

/**
 * The timed replies of every conversation, stored and open: the stored rows are read when the component mounts and
 * again when a reply's stream ends, and the loaded conversations' replies are merged in. A failed read keeps the rows
 * read before it. The replies are local, so there is no offline state.
 */
export function useReplyStats(): ReplyStat[] {
  const sessions = useChatStore((s) => s.sessions);
  const streaming = useChatStore((s) => s.isStreaming);
  const [stored, setStored] = useState<ReplyStat[]>([]);

  useEffect(() => {
    if (streaming) return undefined;
    let current = true;
    loadReplyStats()
      .then((rows) => {
        if (current) setStored(rows);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [streaming]);

  return useMemo(() => [...stored, ...replyStatsOfSessions(sessions)], [stored, sessions]);
}
