import type { DispatchTask } from "../types";
import { formatDateTime } from "./dateTime";
import { cutChars } from "./dispatchTask";
import { parseThinking } from "./thinking";

/** The most of the previous run's result a run is given, in characters. */
export const PREVIOUS_RESULT_MAX_CHARS = 800;

/** The start of the appended previous result. The run's own request is the text before it. */
const PREVIOUS_RESULT_LEAD = "Result of the previous run (";

/** Where the appended previous result starts in a run's prompt message. */
const PREVIOUS_RESULT_MARK = `\n\n${PREVIOUS_RESULT_LEAD}`;

/** A previous run's result, as the next run is given it: the report and when the run finished (epoch ms). */
interface PreviousResult {
  report: string;
  at: number;
}

/**
 * The previous run's result to give a run, or null when there is none. It is given only when the previous conversation
 * finished as done with a report, and only when the run does not use the earlier runs as context (those already show it).
 * The report has no thinking in it, and is cut to PREVIOUS_RESULT_MAX_CHARS.
 */
export function previousResultOf(
  previous: Pick<DispatchTask, "status" | "report" | "finishedAt" | "createdAt"> | undefined,
  useHistory: boolean,
): PreviousResult | null {
  if (useHistory || !previous || previous.status !== "done" || previous.report === null)
    return null;
  const report = cutChars(parseThinking(previous.report).answer, PREVIOUS_RESULT_MAX_CHARS);
  if (report === "") return null;
  return { report, at: previous.finishedAt ?? previous.createdAt };
}

/**
 * The prompt message of a run: the goal, then (when there is one) the previous result for comparison. The date is
 * the local date and time the previous run finished.
 */
export function runPromptOf(goal: string, previous: PreviousResult | null): string {
  if (previous === null) return goal;
  const when = formatDateTime(previous.at) ?? "";
  const lead = `${PREVIOUS_RESULT_LEAD}${when}), for comparison only. Check again; do not assume it still holds:`;
  return `${goal}\n\n${lead}\n${previous.report}`;
}

/** The request a stored user message carries: the text before an appended previous result, so it is quoted without it. */
export function withoutPreviousResult(text: string): string {
  const mark = text.indexOf(PREVIOUS_RESULT_MARK);
  return mark < 0 ? text : text.slice(0, mark);
}
