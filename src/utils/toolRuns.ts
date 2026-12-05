import type { Message, ToolRecord } from "../types";
import { type AskCall, isAskTool, parseAskCall } from "./askUser";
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

/** A question the model asked the user (an `ask_user` row). It is drawn as its own item, with its answers. */
export interface QuestionItem {
  kind: "question";
  /** The id of the row. Stable as the list grows. */
  key: string;
  message: Message;
  ask: AskCall;
}

export type MessageItem = PlainMessageItem | ToolRun | QuestionItem;

/** True for an assistant turn that made tool calls. Errors and system lines never count. */
export function isCallingTurn(message: Pick<Message, "role" | "kind" | "isError" | "toolCalls">) {
  return isReplyMessage(message) && (message.toolCalls?.length ?? 0) > 0;
}

/** True when a calling turn also has visible answer text. Such a turn is drawn as a normal bubble, in place. */
export function hasAnswerText(message: Pick<Message, "content">): boolean {
  return parseThinking(message.content).answer !== "";
}

/**
 * Groups the messages into plain items, tool runs and questions, keeping their order. A run starts at a calling
 * turn without answer text or a tool row, and continues over every following such turn and tool row.
 * A calling turn with answer text is a plain message: it ends the run, is drawn as its bubble in place,
 * and its tool rows start a new run. An answered `ask_user` row is a question: it ends the run and is its own
 * item. A run left with no tool row when a question ends it is dropped. Any other message (a user message,
 * a final answer, a system line or a summary) also ends the run.
 */
/** The element id of a tool run block, from the run's key. The Dispatch tool activity list scrolls to it. */
export function toolRunAnchor(key: string): string {
  return `tool-run-${key}`;
}

export function groupToolRuns(messages: readonly Message[]): MessageItem[] {
  const items: MessageItem[] = [];
  let run: ToolRun | null = null;

  for (const message of messages) {
    if (isCallingTurn(message) && !hasAnswerText(message)) {
      run = openRun(items, run, message);
      run.rounds.push({ calling: message, rows: [] });
      continue;
    }
    if (isToolMessage(message)) {
      const ask = askCallOf(message);
      if (ask) {
        dropEmptyRun(items, run);
        run = null;
        items.push({ kind: "question", key: message.id, message, ask });
      } else {
        run = openRun(items, run, message);
        appendRow(run, message);
      }
      continue;
    }
    run = null;
    items.push({ kind: "message", message });
  }
  return items;
}

/**
 * The question of an answered `ask_user` row, or null. A row is a question only when its record names the tool, ran
 * (status ok) and its arguments parse. Any other row, a damaged one included, is a normal tool row.
 */
function askCallOf(message: Message): AskCall | null {
  const record = message.toolRecord;
  if (record?.status !== "ok" || !isAskTool(record.name)) return null;
  const parsed = parseAskCall({ arguments: record.arguments });
  return parsed.ok ? parsed.ask : null;
}

/** Removes the run from `items` when it holds no tool row: a question that follows it leaves nothing to fold. */
function dropEmptyRun(items: MessageItem[], run: ToolRun | null): void {
  if (!run || toolRunCallCount(run) > 0) return;
  const at = items.indexOf(run);
  if (at >= 0) items.splice(at, 1);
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
