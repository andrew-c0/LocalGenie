import type { Message, ToolRecord } from "../types";
import { parseThinking } from "./thinking";
import { type ToolStatusText, toolStatusText } from "./toolLines";
import { isReplyMessage, isToolMessage } from "./toolRecords";

/**
 * One assistant turn that made tool calls, with the tool rows that answered it, in order. The turn has no
 * answer text (a turn with text is a plain bubble). Absent when the rows have no such turn before them.
 */
export interface ToolRound {
  calling?: Message;
  rows: Message[];
}

/** Consecutive tool-call turns and their tool rows, shown as one block. */
export interface ToolRun {
  kind: "run";
  /** The id of the run's first message. Stable while the run grows. */
  key: string;
  rounds: ToolRound[];
}

/** A message drawn on its own, as it always was. */
export interface PlainMessageItem {
  kind: "message";
  message: Message;
}

export type MessageItem = PlainMessageItem | ToolRun;

/** True for an assistant turn that made tool calls. Errors and system lines never count. */
export function isCallingTurn(message: Pick<Message, "role" | "kind" | "isError" | "toolCalls">) {
  return isReplyMessage(message) && (message.toolCalls?.length ?? 0) > 0;
}

/** True when a calling turn also has visible answer text. Such a turn is drawn as a normal bubble, in place. */
export function hasAnswerText(message: Pick<Message, "content">): boolean {
  return parseThinking(message.content).answer !== "";
}

/**
 * Groups the messages into plain items and tool runs, keeping their order. A run starts at a calling
 * turn without answer text or a tool row, and continues over every following such turn and tool row.
 * A calling turn with answer text is a plain message: it ends the run, is drawn as its bubble in place,
 * and its tool rows start a new run. Any other message (a user message, a final answer, a system line
 * or a summary) also ends the run.
 */
export function groupToolRuns(messages: Message[]): MessageItem[] {
  const items: MessageItem[] = [];
  let run: ToolRun | null = null;

  for (const message of messages) {
    if (isCallingTurn(message) && !hasAnswerText(message)) {
      run = openRun(items, run, message);
      run.rounds.push({ calling: message, rows: [] });
    } else if (isToolMessage(message)) {
      run = openRun(items, run, message);
      appendRow(run, message);
    } else {
      run = null;
      items.push({ kind: "message", message });
    }
  }
  return items;
}

/** The open run, or a new one added to `items` when there is none. */
function openRun(items: MessageItem[], run: ToolRun | null, first: Message): ToolRun {
  if (run) return run;
  const created: ToolRun = { kind: "run", key: first.id, rounds: [] };
  items.push(created);
  return created;
}

/** A tool row joins the newest round. A row with no round before it starts one without a turn. */
function appendRow(run: ToolRun, row: Message) {
  const newest = run.rounds[run.rounds.length - 1];
  if (newest) newest.rows.push(row);
  else run.rounds.push({ rows: [row] });
}

/** The number of tool rows in a run: the calls that have a result to show. A call still running has none yet. */
export function toolRunCallCount(run: ToolRun): number {
  return run.rounds.reduce((total, round) => total + round.rows.length, 0);
}

/** The header text of a run: how many tools it used. */
export function toolRunHeaderText(callCount: number): string {
  if (callCount === 0) return "Calling tools";
  return callCount === 1 ? "Used 1 tool" : `Used ${callCount} tools`;
}

/** The sum of the durations the calls report, or undefined when none reports one. */
export function toolRunDurationMs(run: ToolRun): number | undefined {
  let total: number | undefined;
  for (const record of runRecords(run)) {
    if (record.durationMs !== undefined) total = (total ?? 0) + record.durationMs;
  }
  return total;
}

/**
 * The warning status of a run: a call that failed, was denied or was stopped. One such call reads as
 * its own status; several read as a count. Null when every call completed.
 */
export function toolRunProblem(run: ToolRun): ToolStatusText | null {
  const problems = runRecords(run).filter((record) => record.status !== "ok");
  if (problems.length === 0) return null;
  if (problems.length === 1) {
    const [only] = problems;
    return { ...toolStatusText(only.status, only.durationMs), warning: true };
  }
  return { text: `${problems.length} did not complete`, warning: true };
}

/** The records of the run's rows. A row whose record is damaged has none and is left out. */
function runRecords(run: ToolRun): ToolRecord[] {
  const records: ToolRecord[] = [];
  for (const round of run.rounds) {
    for (const row of round.rows) {
      if (row.toolRecord) records.push(row.toolRecord);
    }
  }
  return records;
}
