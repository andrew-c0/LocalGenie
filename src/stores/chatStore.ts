import { create } from "zustand";
import * as db from "../services/database";
import type {
  ActiveStream,
  ChatSession,
  ChatSettingsOverrides,
  ChatToolCall,
  Message,
  ReplyUsage,
  SessionKind,
} from "../types";
import { canRemoveFrom } from "../utils/compaction";
import { chatSessionsOf } from "../utils/conversations";
import { isReplyMessage } from "../utils/toolRecords";

/** Max characters used for auto-generated session titles from the first message. */
const AUTO_TITLE_MAX_LENGTH = 50;

/** A conversation's messages as the store tracks their read: in progress, or failed with the raw error. */
export type MessageLoad = { status: "loading" } | { status: "failed"; error: unknown };

/** Reads in flight, by session id. A second request for the same conversation awaits the first. Not in the state: a promise is not data. */
const pendingLoads = new Map<string, Promise<void>>();

/** Calculate total characters across all messages in a session. */
function calcContextChars(messages: Message[]): number {
  return messages.reduce((sum, m) => sum + m.content.length, 0);
}

/**
 * The messages of a conversation, or none when it is not in the store. A conversation whose messages are not read yet
 * holds none: call `ensureMessagesLoaded` before reading or writing them.
 */
export function messagesOf(sessionId: string): Message[] {
  return useChatStore.getState().sessions.find((s) => s.id === sessionId)?.messages ?? [];
}

/** What a session is: a conversation (`chat`) or a Dispatch session. A session not in the store is a chat. */
export function kindOf(sessionId: string): SessionKind {
  return useChatStore.getState().sessions.find((s) => s.id === sessionId)?.kind ?? "chat";
}

/** The settings a conversation overrides, or undefined when it overrides none. */
export function overridesOf(sessionId: string): ChatSettingsOverrides | undefined {
  return useChatStore.getState().sessions.find((s) => s.id === sessionId)?.settingsOverrides;
}

/**
 * True when a session has at least one message. Once its messages are loaded that is what they hold. Before that,
 * the stored count says so (a listed conversation with messages is never empty), and a message added in memory counts
 * too. A draft has neither.
 */
export function hasMessages(session: ChatSession): boolean {
  if (session.messages.length > 0) return true;
  return !session.messagesLoaded && session.messageCount > 0;
}

/**
 * The loaded messages with the local ones that are not among them. A message added while the read ran is kept; a
 * message with the same id as a loaded one takes the loaded copy. Sorted by time, so the order is the conversation's.
 */
export function mergeLoadedMessages(
  loaded: readonly Message[],
  local: readonly Message[],
): Message[] {
  const loadedIds = new Set(loaded.map((m) => m.id));
  const added = local.filter((m) => !loadedIds.has(m.id));
  return [...loaded, ...added].sort((a, b) => a.timestamp - b.timestamp);
}

/** A session with its messages read: the merged messages, and the context size they give. */
function withLoadedMessages(session: ChatSession, loaded: Message[]): ChatSession {
  const messages = mergeLoadedMessages(loaded, session.messages);
  return {
    ...session,
    messages,
    messagesLoaded: true,
    contextChars: calcContextChars(messages),
  };
}

/**
 * A session with its messages replaced. The context size is counted from them only once they are all loaded: before
 * that the stored value stays, since the list holds only the messages added in memory.
 */
function withMessages(session: ChatSession, messages: Message[]): ChatSession {
  return {
    ...session,
    messages,
    contextChars: session.messagesLoaded ? calcContextChars(messages) : session.contextChars,
  };
}

/** A copy of a record without one key. */
function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

/**
 * Reads a conversation's messages when they are not in memory yet. Every caller that reads or writes a conversation's
 * messages awaits this first, so a write never lands on an unloaded conversation. Rejects when the read fails.
 */
export function ensureMessagesLoaded(sessionId: string): Promise<void> {
  return useChatStore.getState().loadMessages(sessionId);
}

interface ChatState {
  sessions: ChatSession[];
  /** True once the saved conversations were read. Until then a list of them is loading, not empty. */
  sessionsLoaded: boolean;
  /** The failure of the saved conversations' read, or null. Shown where they are listed. */
  sessionsLoadError: unknown;
  /**
   * Per conversation, the read of its messages while it runs or after it failed. Absent once the messages are loaded.
   * The conversation page shows its skeleton or its Try again block from this.
   */
  messageLoads: Record<string, MessageLoad>;
  activeSessionId: string | null;
  isStreaming: boolean;
  /** Stream in flight. Events are matched by its id and written to its session. */
  activeStream: ActiveStream | null;
  /** True while the conversation is summarised before a send. The input waits and stop cancels it. */
  compacting: boolean;
  /** Job of the running summary, for cancelling it. Null when none runs. */
  compactionJobId: string | null;
  /** The conversation the running summary belongs to. Null when none runs. */
  compactingSessionId: string | null;
  /**
   * The chat whose tool run is in progress. Between two requests of the run no stream is open, so this names the
   * chat that holds the model. Null when no chat tool run is in progress.
   */
  toolRunSessionId: string | null;
  retryFromMessageId: string | null;
  /** Timestamp when the last send was triggered — used for generation stats. */
  lastSendTime: number;

  createSession: (modelId?: string) => string;
  /** Adds a session, or replaces the one with its id. Used for a Dispatch task's session when it is created. */
  addSession: (session: ChatSession) => void;
  deleteSession: (id: string) => void;
  setActiveSession: (id: string | null) => void;
  /**
   * Reads a listed conversation's messages into the store. Resolves at once when it is unknown or already loaded, and
   * shares a read already in flight. Rejects when the read fails; the failure stays in `messageLoads`, and a later call
   * reads again. Writes to the messages (below) need this loaded first: they act on the messages in memory.
   */
  loadMessages: (sessionId: string) => Promise<void>;
  addMessage: (sessionId: string, message: Message) => void;
  /** Inserts a message just before the message with `beforeId`. Does nothing when that message is not there. */
  insertMessageBefore: (sessionId: string, beforeId: string, message: Message) => void;
  updateLastAssistantMessage: (sessionId: string, content: string) => void;
  updateMessageStats: (sessionId: string, messageId: string, stats: Message["stats"]) => void;
  updateMessageUsage: (sessionId: string, messageId: string, usage: ReplyUsage) => void;
  updateMessageFinishReason: (sessionId: string, messageId: string, finishReason: string) => void;
  /** Sets the tool calls an assistant reply made. Replaces any calls it had. */
  updateMessageToolCalls: (sessionId: string, messageId: string, toolCalls: ChatToolCall[]) => void;
  /** Removes the message and every message after it. */
  removeMessagesFrom: (sessionId: string, messageId: string) => void;
  removeMessagesAfter: (sessionId: string, messageId: string) => void;
  setStreaming: (streaming: boolean) => void;
  setActiveStream: (stream: ActiveStream | null) => void;
  /** Marks a summary as running under `jobId` for `sessionId`, or clears the mark with null. */
  setCompacting: (jobId: string | null, sessionId?: string) => void;
  setToolRunSessionId: (sessionId: string | null) => void;
  setRetryFromMessageId: (id: string | null) => void;
  setLastSendTime: (time: number) => void;
  loadSessions: (sessions: ChatSession[]) => void;
  /** Records that the saved conversations could not be read. The first read's failure, shown where they are listed. */
  failSessionsLoad: (error: unknown) => void;
  setSessionModel: (sessionId: string, modelId: string) => void;
  /** Pins or unpins a conversation. Leaves updatedAt alone so the list order by recency holds. */
  setSessionPinned: (sessionId: string, pinned: boolean) => void;
  /** Sets the settings a chat overrides, or clears them with undefined. Saved like a pin change. */
  setSessionOverrides: (sessionId: string, overrides: ChatSettingsOverrides | undefined) => void;
  /** Renames a conversation. Auto-titling only replaces "New Chat", so a rename is kept. */
  renameSession: (sessionId: string, title: string) => void;
  /** Drops empty conversations (no messages yet), except `keepId`. Nothing is stored for them. */
  discardEmptySessions: (keepId: string | null) => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  sessions: [],
  sessionsLoaded: false,
  sessionsLoadError: null,
  messageLoads: {},
  activeSessionId: null,
  isStreaming: false,
  activeStream: null,
  compacting: false,
  compactionJobId: null,
  compactingSessionId: null,
  toolRunSessionId: null,
  retryFromMessageId: null,
  lastSendTime: 0,

  createSession: (modelId?: string) => {
    // One empty draft at a time: a new conversation opens the existing empty one.
    const draft = chatSessionsOf(get().sessions).find((s) => !hasMessages(s));
    if (draft) return draft.id;

    const id = crypto.randomUUID();
    const now = Date.now();
    const session: ChatSession = {
      id,
      title: "New Chat",
      messages: [],
      messagesLoaded: true,
      messageCount: 0,
      hasFiles: false,
      latestReply: "",
      latestModelId: null,
      modelId,
      contextChars: 0,
      createdAt: now,
      updatedAt: now,
      pinned: false,
      kind: "chat",
    };
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: id,
    }));
    return id;
  },

  addSession: (session: ChatSession) => {
    set((state) => ({
      sessions: state.sessions.some((s) => s.id === session.id)
        ? state.sessions.map((s) => (s.id === session.id ? session : s))
        : [session, ...state.sessions],
    }));
  },

  deleteSession: (id: string) => {
    set((state) => {
      const filtered = state.sessions.filter((s) => s.id !== id);
      return {
        sessions: filtered,
        messageLoads: withoutKey(state.messageLoads, id),
        activeSessionId:
          state.activeSessionId === id
            ? (chatSessionsOf(filtered)[0]?.id ?? null)
            : state.activeSessionId,
      };
    });
  },

  setActiveSession: (id: string | null) => {
    set({ activeSessionId: id });
  },

  loadMessages: (sessionId: string) => {
    const session = get().sessions.find((s) => s.id === sessionId);
    if (!session || session.messagesLoaded) return Promise.resolve();
    const pending = pendingLoads.get(sessionId);
    if (pending) return pending;

    set((state) => ({
      messageLoads: { ...state.messageLoads, [sessionId]: { status: "loading" } },
    }));
    const load = db.loadSessionMessages(sessionId).then(
      (loaded) => {
        pendingLoads.delete(sessionId);
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId ? withLoadedMessages(s, loaded) : s,
          ),
          messageLoads: withoutKey(state.messageLoads, sessionId),
        }));
      },
      (error: unknown) => {
        pendingLoads.delete(sessionId);
        set((state) => ({
          messageLoads: { ...state.messageLoads, [sessionId]: { status: "failed", error } },
        }));
        throw error;
      },
    );
    pendingLoads.set(sessionId, load);
    return load;
  },

  insertMessageBefore: (sessionId: string, beforeId: string, message: Message) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const index = s.messages.findIndex((m) => m.id === beforeId);
        if (index < 0) return s;
        return withMessages(s, [
          ...s.messages.slice(0, index),
          message,
          ...s.messages.slice(index),
        ]);
      }),
    }));
  },

  addMessage: (sessionId: string, message: Message) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...withMessages(s, [...s.messages, message]),
          updatedAt: Date.now(),
          // Auto-title from first user message
          title:
            s.title === "New Chat" && message.role === "user"
              ? message.content.slice(0, AUTO_TITLE_MAX_LENGTH) +
                (message.content.length > AUTO_TITLE_MAX_LENGTH ? "..." : "")
              : s.title,
        };
      }),
    }));
  },

  updateLastAssistantMessage: (sessionId: string, content: string) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const msgs = [...s.messages];
        const last = msgs[msgs.length - 1];
        // Only the last message, and only when it is a reply: a trailing tool row is never overwritten.
        if (last && isReplyMessage(last)) {
          msgs[msgs.length - 1] = { ...last, content };
        }
        return {
          ...withMessages(s, msgs),
          updatedAt: Date.now(),
        };
      }),
    }));
  },

  updateMessageStats: (sessionId: string, messageId: string, stats: Message["stats"]) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          messages: s.messages.map((m) => (m.id === messageId ? { ...m, stats } : m)),
        };
      }),
    }));
  },

  updateMessageUsage: (sessionId: string, messageId: string, usage: ReplyUsage) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          messages: s.messages.map((m) => (m.id === messageId ? { ...m, usage } : m)),
        };
      }),
    }));
  },

  updateMessageFinishReason: (sessionId: string, messageId: string, finishReason: string) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          messages: s.messages.map((m) => (m.id === messageId ? { ...m, finishReason } : m)),
        };
      }),
    }));
  },

  updateMessageToolCalls: (sessionId: string, messageId: string, toolCalls: ChatToolCall[]) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          messages: s.messages.map((m) => (m.id === messageId ? { ...m, toolCalls } : m)),
        };
      }),
    }));
  },

  removeMessagesFrom: (sessionId: string, messageId: string) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const idx = s.messages.findIndex((m) => m.id === messageId);
        // A covered message or a summary row is never removed, so the store refuses the whole range.
        if (idx < 0 || !canRemoveFrom(s.messages, idx)) return s;
        return {
          ...withMessages(s, s.messages.slice(0, idx)),
          updatedAt: Date.now(),
        };
      }),
    }));
  },

  removeMessagesAfter: (sessionId: string, messageId: string) => {
    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const idx = s.messages.findIndex((m) => m.id === messageId);
        // Removes the messages after `messageId`, so the same guard applies to the range it removes.
        if (idx < 0 || !canRemoveFrom(s.messages, idx)) return s;
        return {
          ...withMessages(s, s.messages.slice(0, idx + 1)),
          updatedAt: Date.now(),
        };
      }),
    }));
  },

  setActiveStream: (stream: ActiveStream | null) => {
    set({ activeStream: stream });
  },

  setStreaming: (streaming: boolean) => {
    set({ isStreaming: streaming });
  },

  setRetryFromMessageId: (id: string | null) => {
    set({ retryFromMessageId: id });
  },

  setCompacting: (jobId: string | null, sessionId?: string) => {
    set({
      compacting: jobId !== null,
      compactionJobId: jobId,
      compactingSessionId: jobId === null ? null : (sessionId ?? null),
    });
  },

  setToolRunSessionId: (sessionId: string | null) => {
    set({ toolRunSessionId: sessionId });
  },

  setLastSendTime: (time: number) => {
    set({ lastSendTime: time });
  },

  loadSessions: (sessions: ChatSession[]) => {
    // The URL decides which chat is open, so loading sessions does not pick one.
    set({ sessions, sessionsLoaded: true, sessionsLoadError: null });
  },

  failSessionsLoad: (error: unknown) => {
    set({ sessionsLoadError: error });
  },

  setSessionModel: (sessionId: string, modelId: string) => {
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === sessionId ? { ...s, modelId, updatedAt: Date.now() } : s,
      ),
    }));
  },

  setSessionPinned: (sessionId: string, pinned: boolean) => {
    set((state) => ({
      sessions: state.sessions.map((s) => (s.id === sessionId ? { ...s, pinned } : s)),
    }));
  },

  setSessionOverrides: (sessionId: string, overrides: ChatSettingsOverrides | undefined) => {
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === sessionId ? { ...s, settingsOverrides: overrides } : s,
      ),
    }));
  },

  renameSession: (sessionId: string, title: string) => {
    const next = title.trim();
    if (!next) return;
    set((state) => ({
      sessions: state.sessions.map((s) => (s.id === sessionId ? { ...s, title: next } : s)),
    }));
  },

  discardEmptySessions: (keepId: string | null) => {
    // A Dispatch task's session stays even while it is empty: the task is stored without messages until it starts.
    // A stored conversation whose messages are not read yet has messages (see `hasMessages`), so it stays too.
    set((state) => ({
      sessions: state.sessions.filter(
        (s) => s.kind === "dispatch" || hasMessages(s) || s.id === keepId,
      ),
    }));
  },
}));
