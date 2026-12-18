import { useCallback, useEffect } from "react";
import { ensureMessagesLoaded, useChatStore } from "../stores/chatStore";
import type { MessagesStatus } from "../types";

/** Where the messages of the open conversation stand, and the way to read them again. */
export interface ConversationMessages {
  status: MessagesStatus;
  /** The raw failure of the read when status is error, kept for its technical text. Null otherwise. */
  error: unknown;
  /** Reads the messages again after a failure. */
  retry: () => void;
}

/**
 * True when the conversation's messages are in memory. No conversation (null, or an id the store does not hold) has
 * nothing to wait for, so it reads as loaded.
 */
export function useMessagesLoaded(sessionId: string | null): boolean {
  return useChatStore(
    (s) =>
      sessionId === null ||
      (s.sessions.find((session) => session.id === sessionId)?.messagesLoaded ?? true),
  );
}

/**
 * The messages of a conversation as the page shows them. The read starts when the conversation is in the store and
 * is not loaded yet; a failed read is kept until the next read, which `retry` starts. A read that fails is reported
 * here, never dropped: the page shows it with a Try again block.
 */
export function useConversationMessages(sessionId: string | null): ConversationMessages {
  const isKnown = useChatStore(
    (s) => sessionId !== null && s.sessions.some((session) => session.id === sessionId),
  );
  const loaded = useMessagesLoaded(sessionId);
  const failure = useChatStore((s) => (sessionId === null ? undefined : s.messageLoads[sessionId]));

  // Runs once the conversation is known: at startup the list may still be loading when the page opens.
  useEffect(() => {
    if (sessionId !== null && isKnown) void ensureMessagesLoaded(sessionId).catch(() => undefined);
  }, [sessionId, isKnown]);

  const retry = useCallback(() => {
    if (sessionId !== null) void ensureMessagesLoaded(sessionId).catch(() => undefined);
  }, [sessionId]);

  if (loaded) return { status: "loaded", error: null, retry };
  if (failure && failure.status === "failed") {
    return { status: "error", error: failure.error, retry };
  }
  return { status: "loading", error: null, retry };
}
