import { useMemo } from "react";
import { useChatStore } from "../stores/chatStore";
import { useDispatchStore } from "../stores/dispatchStore";
import {
  type ConversationEntry,
  chatEntriesOf,
  dispatchEntriesOf,
} from "../utils/conversationEntries";

/** The chats as entries, newest first, without drafts. Recomputed only when the sessions change. */
export function useChatEntries(): ConversationEntry[] {
  const sessions = useChatStore((s) => s.sessions);
  return useMemo(() => chatEntriesOf(sessions), [sessions]);
}

/** Every Dispatch conversation as an entry, newest first. Recomputed when the conversations or their sessions change. */
export function useDispatchEntries(): ConversationEntry[] {
  const tasks = useDispatchStore((s) => s.tasks);
  const sessions = useChatStore((s) => s.sessions);
  return useMemo(() => dispatchEntriesOf(tasks, sessions), [tasks, sessions]);
}
