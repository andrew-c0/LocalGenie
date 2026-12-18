import type { MessagesStatus } from "../types";

/** What a chat's message field waits for before it can send: a reply or summary, a Dispatch turn, the CLI and the server. */
export interface ChatSubmitState {
  /** A reply or a summary is in progress, in any chat. */
  busy: boolean;
  dispatchRunning: boolean;
  /** The reason the GenieX CLI is missing, or null when it is installed. */
  cliLock: string | null;
  serverRunning: boolean;
}

/**
 * True when a new message can be sent to a chat now, by the composer or by a quick reply to a question. Both take the
 * same send path, so they share this check.
 */
export function canSubmitChat(state: ChatSubmitState): boolean {
  return !state.busy && !state.dispatchRunning && state.cliLock === null && state.serverRunning;
}

/** The Send tooltip of the chat landing when the server is stopped. */
const SERVER_STOPPED_NOTE = "Start the server from the model selector to chat";

/**
 * The landing's message field placeholder: typing and sending starts a new conversation. A missing CLI is the one state
 * the placeholder names; a stopped server is explained by the Send tooltip (`newChatNote`).
 */
export function newChatPlaceholder(cliLock: string | null): string {
  if (cliLock !== null) return "Install the GenieX CLI to chat";
  return "Type to start a new conversation… (Shift+Enter for new line)";
}

/**
 * The Send tooltip of the chat landing: the missing CLI, then the stopped server, then what holds the model. Null when
 * nothing is in the way.
 */
export function newChatNote(state: ChatSubmitState): string | null {
  if (state.cliLock !== null) return state.cliLock;
  if (!state.serverRunning) return SERVER_STOPPED_NOTE;
  return chatBusyNote(state.dispatchRunning, state.busy);
}

/** The message field's placeholder in an open chat: what to type, or why nothing can be typed yet. */
export function chatPlaceholder(cliLock: string | null, serverRunning: boolean): string {
  if (cliLock !== null) return "Install the GenieX CLI to chat";
  return serverRunning
    ? "Type a message… (Shift+Enter for new line)"
    : "Start the GenieX server to chat";
}

/** The line under a chat's field while the model is used elsewhere: a Dispatch turn, or another chat's reply. */
export function chatBusyNote(dispatchRunning: boolean, otherChatBusy: boolean): string | null {
  if (dispatchRunning) return "Dispatch is using the model";
  return otherChatBusy ? "Another chat is using the model." : null;
}

/**
 * The note under a conversation's field while its messages are not in memory: that they are loading, or that the read
 * failed. Null once they are loaded, so nothing is said then.
 */
export function messagesNote(status: MessagesStatus): string | null {
  switch (status) {
    case "loaded":
      return null;
    case "loading":
      return "Loading the conversation…";
    case "error":
      return "The conversation could not be loaded. Try again above.";
  }
}
