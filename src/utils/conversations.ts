import type { ChatSession } from "../types";

/**
 * The conversations a chat list shows: every session but a Dispatch task's. The new-chat draft, the
 * fallback when a chat is deleted and the chat route use these too, so a task is never opened as a chat.
 */
export function chatSessionsOf(sessions: readonly ChatSession[]): ChatSession[] {
  return sessions.filter((session) => session.kind !== "dispatch");
}
