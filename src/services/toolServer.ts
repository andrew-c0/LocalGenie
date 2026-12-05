import { invoke } from "@tauri-apps/api/core";

/**
 * The second GenieX server, which runs the OCR job of the Read text from image tool on its own port, so the chat
 * model stays loaded on the main server. It is started for one job and stopped after it. The backend rejects a start
 * with a readable reason (the port is in use, it is the main server's port, or GenieX is not installed).
 */

/** Starts the tool server on `port`. Rejects with the reason when it cannot start. */
export async function startToolServer(port: number): Promise<void> {
  return invoke("tool_server_start", { port });
}

/** Stops the tool server, if it runs. */
export async function stopToolServer(): Promise<void> {
  return invoke("tool_server_stop");
}
