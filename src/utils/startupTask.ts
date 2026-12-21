/**
 * The Windows startup entry on a Store build, as the backend reports it. "disabled_by_user" means Windows turned
 * it off (the user can switch it back on in Windows Settings); the "by_policy" states are set by an organization.
 * "unavailable" means the entry cannot be read or changed here.
 */
export type StartupTaskStatus =
  | "enabled"
  | "disabled"
  | "disabled_by_user"
  | "disabled_by_policy"
  | "enabled_by_policy"
  | "unavailable";

const STARTUP_TASK_STATUSES: readonly StartupTaskStatus[] = [
  "enabled",
  "disabled",
  "disabled_by_user",
  "disabled_by_policy",
  "enabled_by_policy",
  "unavailable",
];

/** Reads the backend's word. Anything unknown is "unavailable", so the row is hidden rather than guessed. */
export function parseStartupTaskStatus(value: unknown): StartupTaskStatus {
  return STARTUP_TASK_STATUSES.find((status) => status === value) ?? "unavailable";
}

/** What the "Start with Windows" row shows for a status. */
export interface StartupTaskRowView {
  /** False hides the row (the entry cannot be read or changed). */
  visible: boolean;
  checked: boolean;
  disabled: boolean;
  /** Why the toggle is locked, or what Windows did. Null when there is nothing to say. */
  message: string | null;
  messageTone: "warning" | "neutral" | null;
}

/** The row before the first read: visible, off and locked until the status is known. */
const UNREAD_ROW: StartupTaskRowView = {
  visible: true,
  checked: false,
  disabled: true,
  message: null,
  messageTone: null,
};

/** The row for a status: the real state, and a locked toggle with the reason when Windows or the policy decides. */
export function startupTaskRowView(status: StartupTaskStatus | null): StartupTaskRowView {
  switch (status) {
    case null:
      return UNREAD_ROW;
    case "enabled":
      return { visible: true, checked: true, disabled: false, message: null, messageTone: null };
    case "disabled":
      return { visible: true, checked: false, disabled: false, message: null, messageTone: null };
    case "disabled_by_user":
      return {
        visible: true,
        checked: false,
        disabled: true,
        message: "Windows turned this off. Turn it back on in Windows Settings > Apps > Startup.",
        messageTone: "warning",
      };
    case "disabled_by_policy":
      return {
        visible: true,
        checked: false,
        disabled: true,
        message: "Your organization manages this setting.",
        messageTone: "neutral",
      };
    case "enabled_by_policy":
      return {
        visible: true,
        checked: true,
        disabled: true,
        message: "Your organization manages this setting.",
        messageTone: "neutral",
      };
    case "unavailable":
      return { ...UNREAD_ROW, visible: false, disabled: true };
  }
}

/** The one line under the Store build's toggle. The Store build cannot start hidden, so the window opens. */
export const STORE_STARTUP_NOTE = "On the Store version the window opens when Windows starts.";
