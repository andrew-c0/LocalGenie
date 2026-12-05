import { isValidPort, PORT_VALID_RANGE } from "./serverSettings";

/**
 * Pure rules for the port of the tool server (the second GenieX server the OCR tool runs on): its default, what
 * makes a port unusable next to the main server's port, and the words of its Settings row. No state and no I/O.
 */

export const TOOL_SERVER_PORT_DEFAULT = 18182;

export const TOOL_SERVER_PORT_LABEL = "OCR server port";

export const TOOL_SERVER_PORT_HELP =
  "A second GenieX server runs OCR for the Read text from image tool, so the chat model stays loaded. Must differ from the server port.";

export const TOOL_SERVER_PORT_SAME_MESSAGE =
  "The OCR server port must differ from the server port.";

/**
 * Why a tool server port cannot be used, given the main server's port, or null when it can. The port must be in the
 * range the server settings allow and must not be the main server's port.
 */
export function toolServerPortProblem(port: number, mainPort: number): string | null {
  if (!isValidPort(port)) {
    return `Port must be ${PORT_VALID_RANGE.min}–${PORT_VALID_RANGE.max}`;
  }
  return port === mainPort ? TOOL_SERVER_PORT_SAME_MESSAGE : null;
}

/** The saved port when it is a usable port number, else the default. */
export function parseToolServerPort(raw: unknown): number {
  return typeof raw === "number" && isValidPort(raw) ? raw : TOOL_SERVER_PORT_DEFAULT;
}
