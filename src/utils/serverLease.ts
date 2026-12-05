/**
 * Pure rules for the GenieX server lease. Requests that generate on the server hold it shared, so several can run at
 * once as they do today. A tool swap that stops the server holds it exclusively. A waiting swap blocks new shared
 * requests, so a busy conversation cannot starve it. No state and no I/O here.
 */

/** Who holds the server now: how many requests run on it, and the label of the swap that holds it exclusively. */
export interface LeaseState {
  readers: number;
  /** The label of the tool job holding the server exclusively, or null. */
  writer: string | null;
  /** Swaps waiting for the shared requests to finish. */
  writersWaiting: number;
}

export const IDLE_LEASE: LeaseState = { readers: 0, writer: null, writersWaiting: 0 };

/** Text of the refusal a user sees when a model load is asked for during a swap. */
export const TOOL_BUSY_TITLE = "Model busy";
export const TOOL_BUSY_TEXT = "A tool is using the model memory. Try again when it finishes.";

/** A user's model call refused because a tool swap holds the server. The message is the toast text. */
export class ToolBusyError extends Error {
  constructor() {
    super(TOOL_BUSY_TEXT);
    this.name = "ToolBusyError";
  }
}

/** An automated model call that the user stopped while it waited for a tool swap to end. */
export class ServerWaitStoppedError extends Error {
  constructor() {
    super("Stopped while a tool was using the model memory.");
    this.name = "ServerWaitStoppedError";
  }
}

/** A shared request may start when no swap holds the server and none is waiting to. */
export function canRead(state: LeaseState): boolean {
  return state.writer === null && state.writersWaiting === 0;
}

/** A swap may start when no request runs and no other swap holds the server. */
export function canWrite(state: LeaseState): boolean {
  return state.writer === null && state.readers === 0;
}

export function readAcquired(state: LeaseState): LeaseState {
  return { ...state, readers: state.readers + 1 };
}

export function readReleased(state: LeaseState): LeaseState {
  return { ...state, readers: Math.max(0, state.readers - 1) };
}

/** A swap starts waiting. It counts as waiting until it holds the server or gives up. */
export function writeWaiting(state: LeaseState): LeaseState {
  return { ...state, writersWaiting: state.writersWaiting + 1 };
}

/** A waiting swap gets the server. */
export function writeStarted(state: LeaseState, label: string): LeaseState {
  return { ...state, writer: label, writersWaiting: Math.max(0, state.writersWaiting - 1) };
}

/** A waiting swap stops waiting without the server (the user stopped it). */
export function writeAbandoned(state: LeaseState): LeaseState {
  return { ...state, writersWaiting: Math.max(0, state.writersWaiting - 1) };
}

export function writeReleased(state: LeaseState): LeaseState {
  return { ...state, writer: null };
}

/** True while a swap holds the server, so a model load or an unload must wait or be refused. */
export function isHeldExclusively(state: LeaseState): boolean {
  return state.writer !== null;
}
