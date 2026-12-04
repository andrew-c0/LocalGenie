import type { ServerSettings } from "../types";

/**
 * Pure rules for the server log view. Only a server this app started has its output captured, and only
 * this app knows the settings it was started with. No state and no I/O here.
 */

/** The empty state when no server output is captured and the server was not started by this app. */
export const EXTERNAL_SERVER_LOGS_MESSAGE =
  "The server is running from outside this session, so its output is not captured here. Stop it with Stop server above, then load a model: LocalGenie starts a server of its own, and its logs appear here.";

/** The empty state when no server output is captured and no server is running. */
export const NO_SERVER_LOGS_MESSAGE =
  "No server output yet. Start the GenieX server to see its logs here.";

/**
 * True for a server that runs but was not started by this app: it is running and its start settings are
 * unknown (`serverOptions` is set only for a server this app started).
 */
export function isExternalServer(running: boolean, serverOptions: ServerSettings | null): boolean {
  return running && serverOptions === null;
}

/** The text of the empty log view: the outside-server explanation, else the normal empty state. */
export function emptyLogsMessage(external: boolean): string {
  return external ? EXTERNAL_SERVER_LOGS_MESSAGE : NO_SERVER_LOGS_MESSAGE;
}
