import type { ChatSession, ReplyStat } from "../types";

/**
 * The timed replies held in the loaded conversations, in the shape of the stored rows. A reply counts when it is an
 * assistant message with a model and a time and a token count above zero, as `reply_stat_rows` reads them. A reply
 * that has just finished may not be stored yet, so these are merged with the stored rows; the newest one wins.
 */
export function replyStatsOfSessions(sessions: readonly ChatSession[]): ReplyStat[] {
  const replies: ReplyStat[] = [];
  for (const session of sessions) {
    for (const message of session.messages) {
      const stats = message.stats;
      if (message.role !== "assistant" || !stats || !message.modelId?.trim()) continue;
      if (stats.totalTime <= 0 || stats.tokenCount <= 0) continue;
      replies.push({
        modelId: message.modelId,
        isDispatch: session.kind === "dispatch",
        createdAt: message.timestamp,
        timeToFirstTokenMs: stats.timeToFirstToken,
        totalTimeMs: stats.totalTime,
        tokenCount: stats.tokenCount,
        compute: message.compute ?? null,
      });
    }
  }
  return replies;
}
