import type { DispatchStatus, StatusTone } from "../types";

/** What a status icon can show: a Dispatch conversation's status, or a schedule's own state with no conversation behind it. */
export type StatusKey = DispatchStatus | "off" | "not_run";

/** The shape of each status's icon. Every glyph is distinct, so the icon never relies on its colour alone. */
export type StatusGlyph =
  | "queued"
  | "working"
  | "needs_you"
  | "ready"
  | "failed"
  | "stopped"
  | "interrupted"
  | "off"
  | "not_run";

export interface StatusIconInfo {
  /** The word of the status: the icon's tooltip and accessible name. */
  label: string;
  /** The icon's colour. */
  tone: StatusTone;
  glyph: StatusGlyph;
}

/** The header buttons of a conversation. Stop and Send are in the message field, not here. */
export type ConversationAction = "continue" | "delete";

const ICONS: Record<StatusKey, StatusIconInfo> = {
  queued: { label: "Queued", tone: "default", glyph: "queued" },
  running: { label: "Working", tone: "blue", glyph: "working" },
  needs_you: { label: "Needs you", tone: "amber", glyph: "needs_you" },
  done: { label: "Ready", tone: "green", glyph: "ready" },
  failed: { label: "Failed", tone: "red", glyph: "failed" },
  stopped: { label: "Stopped", tone: "default", glyph: "stopped" },
  interrupted: { label: "Interrupted", tone: "cyan", glyph: "interrupted" },
  off: { label: "Off", tone: "default", glyph: "off" },
  not_run: { label: "Not run yet", tone: "default", glyph: "not_run" },
};

/**
 * The header buttons each status offers. A working, waiting or queued conversation offers none (its message field
 * has Stop). A stopped or interrupted one can continue. Delete is not offered while it is busy.
 */
const ACTIONS: Record<DispatchStatus, readonly ConversationAction[]> = {
  queued: [],
  running: [],
  needs_you: [],
  done: ["delete"],
  failed: ["delete"],
  stopped: ["continue", "delete"],
  interrupted: ["continue", "delete"],
};

/** The label, colour and glyph of a status icon. */
export function statusIconOf(status: StatusKey): StatusIconInfo {
  return ICONS[status];
}

/** The header buttons a conversation in this status offers, in button order. */
export function conversationActionsOf(status: DispatchStatus): readonly ConversationAction[] {
  return ACTIONS[status];
}
