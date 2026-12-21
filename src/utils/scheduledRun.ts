import type { DispatchTask, Message, WatchRun } from "../types";
import { formatDateTime } from "./dateTime";
import { isScheduledRunLine, SCHEDULED_RUN_CONTINUES, SCHEDULED_RUN_FRESH } from "./systemEvents";

/** The help under the "Use earlier runs as context" switch when it is off. */
export const HISTORY_OFF_HELP =
  "The history stays on screen, but the model only sees the current run, the result of the last run and the notes it kept. The notes carry over between runs.";

/** The help under the "Use earlier runs as context" switch when it is on. */
export const HISTORY_ON_HELP =
  "The model also sees earlier runs. The context fills up over time and older runs get summarised, so a small model loses detail. The notes carry over between runs too.";

/**
 * The divider type of a run that goes into a kept conversation: a run that uses the earlier runs continues them; any
 * other starts fresh for the model.
 */
export function runDividerTypeOf(useHistory: boolean): string {
  return useHistory ? SCHEDULED_RUN_CONTINUES : SCHEDULED_RUN_FRESH;
}

/** The text of a run's divider: "Scheduled run · <local date and time>". */
export function scheduledRunText(at: number): string {
  return `Scheduled run · ${formatDateTime(at) ?? ""}`;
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

/**
 * The id of the scheduled run a conversation is in now: the newest run divider's id. A kept conversation gets one
 * divider per run, so the id is the same for every call of that run (the divider is stored, so it also holds after a
 * restart) and different on the next run. Undefined when there is no divider, as for a run that starts a new conversation.
 */
export function latestRunIdOf(messages: Message[]): string | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isScheduledRunLine(messages[i])) return messages[i].id;
  }
  return undefined;
}

/**
 * The scheduled run a Dispatch conversation's calls belong to, for `web_fetch`. A conversation a schedule started is
 * scoped to that schedule. Its run is the newest divider's id, else the conversation's own id (a run that starts a new
 * conversation is one conversation, so its id is per run). A conversation started by hand has no scheduled run: null.
 */
export function watchRunOf(
  task: Pick<DispatchTask, "id" | "scheduleId">,
  messages: Message[],
): WatchRun | null {
  if (task.scheduleId === null) return null;
  return { scope: task.scheduleId, run: latestRunIdOf(messages) ?? task.id };
}
