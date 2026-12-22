import { invoke } from "@tauri-apps/api/core";

/**
 * Shows a desktop notification through the app, so the Store build shows it under its package identity.
 * Resolves to true when the notification was sent, and to false when anything fails. Never throws.
 */
export async function notify(title: string, body: string): Promise<boolean> {
  try {
    await invoke("notification_show", { title, body });
    return true;
  } catch (err) {
    console.warn("[notifications] Could not show a notification:", err);
    return false;
  }
}
