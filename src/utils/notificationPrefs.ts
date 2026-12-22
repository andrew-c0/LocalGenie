/** Preference key: the master switch for every desktop notice the app sends. */
export const NOTIFICATIONS_ENABLED_KEY = "notifications_enabled";

/** On until the user turns it off. */
export const NOTIFICATIONS_ENABLED_DEFAULT = true;

/** Opens the Windows notification settings page. Passed to the system shell, so it must stay on the allowed list. */
export const WINDOWS_NOTIFICATION_SETTINGS_URL = "ms-settings:notifications";

/** The result of one attempt to send a desktop notice: sent, or the error text the system returned. */
export type NotifyResult = { sent: true } | { sent: false; error: string };

/** The error for a notice blocked by the master switch. */
export const NOTIFICATIONS_OFF_ERROR = "Desktop notifications are off in Settings.";

/** The message under the test row when the switch is off. */
export const TEST_OFF_MESSAGE = "Turn on desktop notifications to send a test.";

/** The message after a test notice was sent. */
export const TEST_SENT_MESSAGE =
  "Sent. It shows in the Windows notification area. If nothing appears, check Windows notification settings and Focus assist.";

/** The switch from the stored value. Anything that is not a boolean (missing, text, a number) counts as the default. */
export function resolveNotificationsEnabled(stored: unknown): boolean {
  return typeof stored === "boolean" ? stored : NOTIFICATIONS_ENABLED_DEFAULT;
}

/** The message and tone under the test row. `enabled` is null until the saved switch is read. */
export function testNotificationView(
  result: NotifyResult | null,
  enabled: boolean | null,
): { message: string | null; tone: "error" | "neutral" } {
  if (enabled === false) return { message: TEST_OFF_MESSAGE, tone: "neutral" };
  if (result === null) return { message: null, tone: "neutral" };
  if (result.sent) return { message: TEST_SENT_MESSAGE, tone: "neutral" };
  return { message: result.error, tone: "error" };
}
