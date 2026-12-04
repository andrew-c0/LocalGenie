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
