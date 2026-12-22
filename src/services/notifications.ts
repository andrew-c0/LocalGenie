import { invoke } from "@tauri-apps/api/core";
import { errorMessage } from "../utils/errorMessage";
import {
  NOTIFICATIONS_ENABLED_KEY,
  NOTIFICATIONS_OFF_ERROR,
  type NotifyResult,
  resolveNotificationsEnabled,
} from "../utils/notificationPrefs";
import * as db from "./database";

/**
 * The saved master switch for desktop notifications. On when nothing valid is stored, or when the store cannot
 * be read. Never throws.
 */
export async function getNotificationsEnabled(): Promise<boolean> {
  const stored = await db
    .getPreference<boolean>(NOTIFICATIONS_ENABLED_KEY)
    .catch((err: unknown) => {
      console.warn("[notifications] Could not read the notification switch:", err);
      return null;
    });
  return resolveNotificationsEnabled(stored);
}

/** Saves the master switch. Rejects when the save fails, so the caller can say so. */
export async function saveNotificationsEnabled(enabled: boolean): Promise<void> {
  await db.setPreference(NOTIFICATIONS_ENABLED_KEY, enabled, "boolean");
}

/**
 * Shows a desktop notification through the app, so the Store build shows it under its package identity. Every
 * notice goes through here or `notifyIfHidden`, so the master switch applies to all of them. Resolves with the
 * outcome: sent, or the error text (the switch being off counts as an error). Never throws.
 */
export async function notifyResult(title: string, body: string): Promise<NotifyResult> {
  if (!(await getNotificationsEnabled())) return { sent: false, error: NOTIFICATIONS_OFF_ERROR };
  try {
    await invoke("notification_show", { title, body });
    return { sent: true };
  } catch (err) {
    const error = errorMessage(err);
    console.warn("[notifications] Could not show a notification:", err);
    return { sent: false, error };
  }
}

/** Shows a desktop notification. Resolves to true when it was sent, and to false otherwise. Never throws. */
export async function notify(title: string, body: string): Promise<boolean> {
  return (await notifyResult(title, body)).sent;
}
