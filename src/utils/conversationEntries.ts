import type { ChatSession, DispatchStatus, DispatchTask, Message } from "../types";
import { type DispatchTitles, dispatchTitle, dispatchTitlesOf } from "./dispatchTask";
import { ageLabel } from "./dispatchTime";
import { countLabel, shortName } from "./format";
import { plainTextOf } from "./markdownPlain";
import { isToolMessage } from "./toolRecords";

/** The reply snippet on a card or a row keeps this many characters. */
export const SNIPPET_MAX_CHARS = 160;

/**
 * One conversation as the landing pages and the history list show it. A chat and a Dispatch conversation both become
 * one of these, so the same cards, rows and search serve both pages.
 */
export interface ConversationEntry {
  /** The route id: the chat session's id for a chat, the task's id for a Dispatch conversation. */
  id: string;
  /** The chat session that holds the messages. For a chat it is the id; for a Dispatch conversation, its session. */
  sessionId: string;
  title: string;
  /** The latest assistant reply, cut to one line. Empty when there is none yet. */
  snippet: string;
  /** Epoch ms of the last activity. */
  updatedAt: number;
  pinned: boolean;
  /** True when a message in it has a file attached. */
  hasFiles: boolean;
  /** Messages a person reads: not the app's own system lines or tool results. */
  messageCount: number;
  /** The model that answered last, when known. */
  modelId: string | null;
  /** Dispatch only: where the conversation stands. Null for a chat. */
  status: DispatchStatus | null;
  /** Dispatch only: the schedule that started it. Null when it was started by hand, and for a chat. */
  scheduleId: string | null;
  /** The title and the user and assistant text, lower-cased, that a search matches. */
  searchText: string;
}

/**
 * The preview of a reply: its plain text (markdown markup removed) cut to the first `max` characters, on one line, with
 * an ellipsis when it is cut. Counts characters, not UTF-16 units. Empty for blank text. Markdown is removed from the
 * raw text, so tables, fences and lists are read before the line breaks are gone.
 */
export function snippetOf(text: string, max: number = SNIPPET_MAX_CHARS): string {
  const flat = plainTextOf(text);
  const chars = Array.from(flat);
  if (chars.length <= max) return flat;
  return `${chars.slice(0, max).join("").trimEnd()}…`;
}

function isReply(message: Message): boolean {
  return message.role === "assistant" && !message.isError && message.content.trim() !== "";
}

/** The text of the latest assistant reply, or an empty string when there is none. */
export function latestReplyOf(messages: readonly Message[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message && isReply(message)) return message.content;
  }
  return "";
}

/** The model of the latest assistant reply, or null when no reply names one. */
function latestModelOf(messages: readonly Message[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role === "assistant" && message.modelId) return message.modelId;
  }
  return null;
}

/** The number of messages a person reads: not system lines and tool results. */
export function visibleMessageCountOf(messages: readonly Message[]): number {
  return messages.filter((message) => message.kind !== "system" && !isToolMessage(message)).length;
}

/** True when any message has a file attached. */
export function hasFilesOf(messages: readonly Message[]): boolean {
  return messages.some((message) => (message.attachments?.length ?? 0) > 0);
}

/** The lower-cased text a search matches: the given titles, then the user and assistant messages. */
function searchTextOf(titles: readonly string[], messages: readonly Message[]): string {
  const texts = messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .map((message) => message.content);
  return [...titles, ...texts].join("\n").toLocaleLowerCase();
}

/**
 * A chat session as an entry. A conversation with no message is a draft that has not been sent, so it has no entry.
 */
export function chatEntryOf(session: ChatSession): ConversationEntry | null {
  const messageCount = visibleMessageCountOf(session.messages);
  if (messageCount === 0) return null;
  return {
    id: session.id,
    sessionId: session.id,
    title: session.title,
    snippet: snippetOf(latestReplyOf(session.messages)),
    updatedAt: session.updatedAt,
    pinned: session.pinned,
    hasFiles: hasFilesOf(session.messages),
    messageCount,
    modelId: session.modelId ?? latestModelOf(session.messages),
    status: null,
    scheduleId: null,
    searchText: searchTextOf([session.title], session.messages),
  };
}

/** The chats among the sessions (not Dispatch's), newest first. Drafts are left out. */
export function chatEntriesOf(sessions: readonly ChatSession[]): ConversationEntry[] {
  return sortNewestFirst(
    sessions
      .filter((session) => session.kind !== "dispatch")
      .flatMap((session) => {
        const entry = chatEntryOf(session);
        return entry ? [entry] : [];
      }),
  );
}

/**
 * The moment a Dispatch conversation last did something: its creation, the start or end of its latest turn, or its
 * session's last message, whichever is later. A run that goes into a kept conversation moves it on.
 */
export function lastActivityOf(task: DispatchTask, session: ChatSession | undefined): number {
  return Math.max(
    task.createdAt,
    task.startedAt ?? 0,
    task.finishedAt ?? 0,
    session?.updatedAt ?? 0,
  );
}

/** A Dispatch conversation as an entry. Its reply is the latest one in its session, or else its final report. */
export function dispatchEntryOf(
  task: DispatchTask,
  session: ChatSession | undefined,
  titles: DispatchTitles,
): ConversationEntry {
  const messages = session?.messages ?? [];
  const title = dispatchTitle(task, titles);
  const reply = latestReplyOf(messages) || (task.report ?? "");
  return {
    id: task.id,
    sessionId: task.sessionId,
    title,
    snippet: snippetOf(reply),
    updatedAt: lastActivityOf(task, session),
    // The pin is stored on the task's session, like a chat's, so the same list and menu read it.
    pinned: session?.pinned ?? false,
    hasFiles: hasFilesOf(messages),
    messageCount: visibleMessageCountOf(messages),
    modelId: session?.modelId ?? latestModelOf(messages),
    status: task.status,
    scheduleId: task.scheduleId,
    searchText: searchTextOf([title, task.goal], messages),
  };
}

/** Every Dispatch conversation as an entry, newest first. */
export function dispatchEntriesOf(
  tasks: readonly DispatchTask[],
  sessions: readonly ChatSession[],
): ConversationEntry[] {
  const titles = dispatchTitlesOf(sessions);
  const sessionById = new Map(sessions.map((session) => [session.id, session]));
  return sortNewestFirst(
    tasks.map((task) => dispatchEntryOf(task, sessionById.get(task.sessionId), titles)),
  );
}

/** The entries, most recently active first. Returns a new array. */
export function sortNewestFirst(entries: readonly ConversationEntry[]): ConversationEntry[] {
  return [...entries].sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * The muted line of a card: how long ago it was active, its message count and, on a featured card, the model that
 * answered last. For example "3 h ago · 12 messages · Llama 3".
 */
export function conversationMetaOf(
  entry: ConversationEntry,
  now: number,
  withModel = false,
): string {
  const parts = [
    ageLabel(entry.updatedAt, now),
    countLabel(entry.messageCount, "message", "messages"),
  ];
  if (withModel && entry.modelId) parts.push(shortName(entry.modelId));
  return parts.join(" · ");
}
