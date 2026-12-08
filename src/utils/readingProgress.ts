import type { Message } from "../types";
import { isScheduledRunLine } from "./systemEvents";
import { isToolMessage, parseJsonObject } from "./toolRecords";
import { findTermOf } from "./webFetchFind";
import { writtenFilePath } from "./writtenFile";

/** The first line of the reading record a request ends with. The app writes it from the tool results, not the user. */
export const READING_HEADING =
  "Reading record (written by the app from your tool results, not by the user):";

/** The record lists at most this many targets: the ones used most recently. */
export const READING_TARGETS_MAX = 5;

/** A target lists at most this many find terms: the ones searched most recently. */
export const READING_TERMS_MAX = 4;

/** A tool result older than this, against the newest message of the run, is stale and left out of the record. */
export const READING_WINDOW_MS = 60 * 60 * 1000;

/** The record names at most this many files the run wrote: the ones written most recently. */
export const WRITTEN_FILES_MAX = 5;

/** The start of the record's line for the files the run wrote. */
export const WRITTEN_FILES_LEAD = "Files you wrote in this run:";

/** A URL longer than this is shortened for display, but only by dropping its #fragment, which the server never gets. */
export const READING_URL_MAX_CHARS = 200;

/** The two tools that read a target in parts. Their names are the backend's (spec.rs). */
const WEB_FETCH = "web_fetch";
const READ_TEXT_FILE = "read_text_file";
export type ReadTool = typeof WEB_FETCH | typeof READ_TEXT_FILE;

/** The argument that names a read tool's target: a page's URL, a file's path. */
const TARGET_ARGUMENT: Record<ReadTool, "url" | "path"> = {
  [WEB_FETCH]: "url",
  [READ_TEXT_FILE]: "path",
};

/**
 * The truncation note the backend adds to the end of a cut result, with the characters it showed (1-based, inclusive)
 * and the text's length. Anchored to the end: a page's own text cannot end the result with it.
 */
const TRUNCATION_NOTE =
  /\[truncated: showing characters (\d+)-(\d+) of (\d+); call again with start=(\d+) to read on\]$/;

/**
 * The note a find result ends with when more matches are unread: the count (not needed), then the start to read on
 * from. Anchored to the end, so a "File links" block before it does not matter.
 */
const FIND_MORE_NOTE =
  /Note: \d+ more matches? for ".*?"\. Call again with find=".*?" and start=(\d+) to read on\.$/;

/** Characters read, 1-based and inclusive: from `from` to `to`. */
export interface CharRange {
  from: number;
  to: number;
}

/** The newest search of one find term on a target: whether it matched, and where the unread matches start, if any. */
export interface TermSearch {
  term: string;
  matched: boolean;
  moreFrom: number | null;
}

/** What the record holds for one target. */
export interface TargetRecord {
  tool: ReadTool;
  target: string;
  /** The characters read, as runs in order, merged where they touch. Empty when the target was only searched. */
  ranges: CharRange[];
  /** The text's length in characters, from the newest read. Null when the target was only searched. */
  total: number | null;
  /** The newest search of each term, in the order the terms were last searched. */
  searches: TermSearch[];
}

/**
 * How much a run has read and searched, over all its targets. Both numbers only grow while the run goes on, so a
 * summary can tell whether the reading moved on since the one before.
 */
export interface ReadingMeasure {
  /** Distinct characters read, over every target. */
  chars: number;
  /** Distinct (target, find term) pairs searched. */
  searches: number;
}

/** One successful read or find of a target, from one tool result. */
type ToolEvent =
  | { kind: "read"; tool: ReadTool; target: string; range: CharRange | null; total: number }
  | { kind: "search"; tool: ReadTool; target: string; search: TermSearch };

/** How a successful read ended: it was cut after `end` characters of `total`, or it ran to the end. */
type ReadResult = { kind: "cut"; end: number; total: number } | { kind: "whole" };

/** The tool a name belongs to when it is a read tool, else null. */
function readToolOf(name: string): ReadTool | null {
  if (name === WEB_FETCH || name === READ_TEXT_FILE) return name;
  return null;
}

/**
 * The `start` argument: 0 when it is left out, the whole number it gives otherwise. Null when it is not a whole number,
 * so the read is skipped rather than guessed.
 */
function startOf(args: Record<string, unknown> | null): number | null {
  const start = args?.start;
  if (start === undefined) return 0;
  return typeof start === "number" && Number.isInteger(start) && start >= 0 ? start : null;
}

/** The cut note at the very end of a result's text, or null. It must follow a read from `start`. */
function cutNoteAtEnd(content: string, start: number): { end: number; total: number } | null {
  const match = TRUNCATION_NOTE.exec(content.trimEnd());
  if (!match) return null;
  const from = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  if (from !== start + 1 || end < from || total < end) return null;
  return { end, total };
}

/**
 * How a successful read ended. The record's `truncated` flag (set by the backend from its own cut) decides whether
 * the note counts: a result the backend did not cut has no note, whatever its text ends with. Null when the record
 * says the result was cut but its note is not there to read, so the read is skipped.
 */
function readResultOf(
  content: string,
  truncated: boolean | undefined,
  start: number,
): ReadResult | null {
  if (truncated !== false) {
    const note = cutNoteAtEnd(content, start);
    if (note) return { kind: "cut", ...note };
    if (truncated === true) return null;
  }
  return { kind: "whole" };
}

/** The read a read tool's result makes, or null when the call's start is not usable or the result is not a read. */
function readEventOf(
  tool: ReadTool,
  target: string,
  args: Record<string, unknown> | null,
  content: string,
  truncated: boolean | undefined,
): ToolEvent | null {
  const start = startOf(args);
  if (start === null) return null;
  const result = readResultOf(content, truncated, start);
  if (result === null) return null;
  if (result.kind === "cut") {
    return {
      kind: "read",
      tool,
      target,
      range: { from: start + 1, to: result.end },
      total: result.total,
    };
  }
  // A whole read is the text from `start` to the end, so its length gives the text's length.
  const length = Array.from(content).length;
  return {
    kind: "read",
    tool,
    target,
    range: length > 0 ? { from: start + 1, to: start + length } : null,
    total: start + length,
  };
}

/** The search a find result makes: whether it matched, and where its unread matches start. */
function searchOf(term: string, content: string): TermSearch {
  const note = FIND_MORE_NOTE.exec(content.trimEnd());
  return {
    term,
    matched: !content.includes(`No text matches "${term}".`),
    moreFrom: note ? Number(note[1]) : null,
  };
}

/** The event a tool message makes, or null: not a successful read or find of a page or file. */
function eventOf(message: Message): ToolEvent | null {
  const record = message.toolRecord;
  if (!isToolMessage(message) || !record || record.status !== "ok") return null;
  const tool = readToolOf(record.name);
  if (!tool) return null;
  const args = parseJsonObject(record.arguments);
  const target = args?.[TARGET_ARGUMENT[tool]];
  if (typeof target !== "string" || target.trim() === "") return null;
  const term = findTermOf(args);
  if (term !== null) {
    return { kind: "search", tool, target, search: searchOf(term, message.content) };
  }
  return readEventOf(tool, target, args, message.content, record.truncated);
}

/** The ranges with `range` added, merged where they touch or overlap, in order. */
export function addRange(ranges: readonly CharRange[], range: CharRange): CharRange[] {
  const sorted = [...ranges, range].sort((a, b) => a.from - b.from);
  const merged: CharRange[] = [];
  for (const next of sorted) {
    const last = merged[merged.length - 1];
    if (last && next.from <= last.to + 1) {
      merged[merged.length - 1] = { from: last.from, to: Math.max(last.to, next.to) };
    } else {
      merged.push(next);
    }
  }
  return merged;
}

/** How many characters the ranges cover. */
function charsIn(ranges: readonly CharRange[]): number {
  return ranges.reduce((sum, range) => sum + range.to - range.from + 1, 0);
}

/** Moves a target on by one event: a read adds its range and the text's length, a search replaces its term's entry. */
function applyEvent(target: TargetRecord, event: ToolEvent): TargetRecord {
  if (event.kind === "search") {
    const others = target.searches.filter((item) => item.term !== event.search.term);
    return { ...target, searches: [...others, event.search] };
  }
  return {
    ...target,
    ranges: event.range === null ? target.ranges : addRange(target.ranges, event.range),
    total: event.total,
  };
}

/**
 * The record of every target the events name. A target used again (read or searched) moves to the end, so the last
 * one is the most recently used.
 */
function targetsOf(events: readonly ToolEvent[]): TargetRecord[] {
  const byKey = new Map<string, TargetRecord>();
  for (const event of events) {
    const key = JSON.stringify([event.tool, event.target]);
    const before = byKey.get(key) ?? {
      tool: event.tool,
      target: event.target,
      ranges: [],
      total: null,
      searches: [],
    };
    byKey.delete(key);
    byKey.set(key, applyEvent(before, event));
  }
  return [...byKey.values()];
}

/** The messages of the run: those after the newest scheduled-run divider, or all of them when no run has one. */
export function runMessagesOf(messages: readonly Message[]): readonly Message[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isScheduledRunLine(messages[i])) return messages.slice(i + 1);
  }
  return messages;
}

/** The events of the messages stamped at or after `since`, in order. */
function eventsSince(messages: readonly Message[], since: number): ToolEvent[] {
  const events: ToolEvent[] = [];
  for (const message of messages) {
    if (message.timestamp < since) continue;
    const event = eventOf(message);
    if (event) events.push(event);
  }
  return events;
}

/** The targets of the run's reads and searches in the last hour before its newest message, every target. */
function recentTargetsOf(messages: readonly Message[]): TargetRecord[] {
  const run = runMessagesOf(messages);
  const newest = run.reduce((latest, message) => Math.max(latest, message.timestamp), -Infinity);
  return targetsOf(eventsSince(run, newest - READING_WINDOW_MS));
}

/**
 * How much the run has read and searched: every read and search of the run, with no time window and no display limit.
 * It only grows while the run goes on, so a turn can compare two summaries with it.
 */
export function readingMeasureOf(messages: readonly Message[]): ReadingMeasure {
  const targets = targetsOf(eventsSince(runMessagesOf(messages), -Infinity));
  return {
    chars: targets.reduce((sum, target) => sum + charsIn(target.ranges), 0),
    searches: targets.reduce((sum, target) => sum + target.searches.length, 0),
  };
}

/**
 * The target as the line shows it. A URL over the limit loses its #fragment when that brings it under the limit: the
 * fragment is not sent to the server, so the model can still call with the shorter URL. Otherwise the URL is whole.
 */
export function displayTarget(tool: ReadTool, target: string): string {
  if (tool !== WEB_FETCH || target.length <= READING_URL_MAX_CHARS) return target;
  const hash = target.indexOf("#");
  if (hash < 0) return target;
  const withoutFragment = target.slice(0, hash);
  return withoutFragment.length <= READING_URL_MAX_CHARS ? withoutFragment : target;
}

function rangesText(ranges: readonly CharRange[]): string {
  return ranges.map((range) => `${range.from}-${range.to}`).join(", ");
}

/** The start of the first unread character: the end of the run read from the start, or 0 when the start is unread. */
function nextUnreadStart(ranges: readonly CharRange[]): number {
  const first = ranges[0];
  return first?.from === 1 ? first.to : 0;
}

/** True when the characters read run from the start to the end of a text of `total` characters. */
function readToEnd(ranges: readonly CharRange[], total: number): boolean {
  if (ranges.length === 0) return total === 0;
  return ranges.length === 1 && ranges[0].from === 1 && ranges[0].to >= total;
}

/** The read part of a target's line. The answer-now form asks for no call, so it names no start. */
function readPart(target: TargetRecord, answerNow: boolean): string {
  if (target.total === null) return "nothing read.";
  if (readToEnd(target.ranges, target.total)) return "read to the end.";
  const read = target.ranges.length > 0 ? rangesText(target.ranges) : "no characters";
  if (answerNow) return `read ${read} of ${target.total}; the rest not read.`;
  const from = nextUnreadStart(target.ranges);
  return `read ${read} of ${target.total}; unread from start=${from}.`;
}

/** One find term's part of a target's search line. */
function searchPart(search: TermSearch, answerNow: boolean): string {
  const term = `"${search.term}"`;
  if (!search.matched) return `${term}: no match`;
  if (search.moreFrom === null) return `${term}: matched`;
  return answerNow
    ? `${term}: matched, more matches not read`
    : `${term}: matched, more matches unread from start=${search.moreFrom}`;
}

/** The lines for one target: its read part, then the find terms searched on it, when there are any. */
function targetLines(target: TargetRecord, answerNow: boolean): string[] {
  const label = displayTarget(target.tool, target.target);
  const lines = [`- ${label}: ${readPart(target, answerNow)}`];
  const searches = target.searches.slice(-READING_TERMS_MAX);
  if (searches.length > 0) {
    lines.push(`  find: ${searches.map((search) => searchPart(search, answerNow)).join("; ")}.`);
  }
  return lines;
}

/**
 * The distinct files the run wrote, newest last, at most WRITTEN_FILES_MAX. A file written again moves to the end. The
 * run is every message after the newest run divider, with no time limit. Writes are not reading progress, so they are
 * not in the measure.
 */
export function writtenFilesOf(messages: readonly Message[]): string[] {
  let paths: string[] = [];
  for (const message of runMessagesOf(messages)) {
    const path = writtenFilePath(message);
    if (path !== null) paths = [...paths.filter((item) => item !== path), path];
  }
  return paths.slice(-WRITTEN_FILES_MAX);
}

/**
 * The reading record a request ends with, or null when the run has neither a read or search in the last hour nor a file
 * written. Only the targets used most recently are listed. `answerNow` gives the record of a turn that must answer: it
 * says what was read and asks for no call (the files line has no call either way).
 */
export function readingRecordText(messages: readonly Message[], answerNow: boolean): string | null {
  const targets = recentTargetsOf(messages).slice(-READING_TARGETS_MAX);
  const files = writtenFilesOf(messages);
  const lines = targets.flatMap((target) => targetLines(target, answerNow));
  if (files.length > 0) lines.push(`${WRITTEN_FILES_LEAD} ${files.join(", ")}`);
  if (lines.length === 0) return null;
  return [READING_HEADING, ...lines].join("\n");
}
