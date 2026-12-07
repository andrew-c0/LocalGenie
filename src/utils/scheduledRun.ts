import type { Message } from "../types";
import { SCHEDULED_RUN_CONTINUES, SCHEDULED_RUN_FRESH } from "./systemEvents";

/** The help under the "Use earlier runs as context" switch when it is off. */
export const HISTORY_OFF_HELP =
  "The history stays on screen, but the model only sees the current run.";

/** The help under the "Use earlier runs as context" switch when it is on. */
export const HISTORY_ON_HELP =
  "The model also sees earlier runs. The context fills up over time and older runs get summarised, so a small model loses detail.";

/**
 * The divider type of a run that goes into a kept conversation: a run that uses the earlier runs continues them; any
 * other starts fresh for the model.
 */
export function runDividerTypeOf(useHistory: boolean): string {
  return useHistory ? SCHEDULED_RUN_CONTINUES : SCHEDULED_RUN_FRESH;
}

/** The text of a run's divider: "Scheduled run · <local date and time>". */
export function scheduledRunText(at: number): string {
  return `Scheduled run · ${new Date(at).toLocaleString()}`;
}

/** A run's divider, a system line dated `at` (epoch ms). Stored like the app's other system lines, never sent. */
export function scheduledRunLine(systemType: string, at: number): Message {
  return {
    id: crypto.randomUUID(),
    role: "system",
    kind: "system",
    systemType,
    content: scheduledRunText(at),
    timestamp: at,
  };
}

/** The label of a schedule's conversations on its row: one kept conversation or a new one each run. */
export function conversationKeepLabel(sameConversation: boolean, useHistory: boolean): string {
  if (!sameConversation) return "New conversation each run";
  return useHistory ? "One conversation, earlier runs as context" : "One conversation";
}
