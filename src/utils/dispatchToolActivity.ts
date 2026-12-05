import type { Message, ToolRecord } from "../types";
import { toolLabel, toolTargetSummary } from "./toolLines";
import { TOOL_TEXT } from "./toolLoop";
import { groupToolRuns } from "./toolRuns";
import { writtenFilePath } from "./writtenFile";

/** The outcome a tool call shows in the activity list. A call that did not run is "skipped". */
export type ActivityOutcome = "ok" | "failed" | "denied" | "skipped" | "cancelled";

export const ACTIVITY_OUTCOME_LABEL: Record<ActivityOutcome, string> = {
  ok: "Done",
  failed: "Failed",
  denied: "Denied",
  skipped: "Skipped",
  cancelled: "Cancelled",
};

/** True for an outcome that did not complete as the model asked: a failure, a denial or a stop. */
export function isWarningOutcome(outcome: ActivityOutcome): boolean {
  return outcome === "failed" || outcome === "denied" || outcome === "cancelled";
}

/** The results that mean the call did not run: a skipped call, a tool that is off, or no search source on. */
const NOT_RUN_TEXTS = new Set<string>([TOOL_TEXT.skipped, TOOL_TEXT.off, TOOL_TEXT.noSource]);

/**
 * The outcome of one tool row. A "denied" row whose text says the call did not run (skipped, off, no source) reads as
 * skipped; a user's denial stays denied.
 */
export function activityOutcomeOf(
  record: Pick<ToolRecord, "status">,
  content: string,
): ActivityOutcome {
  switch (record.status) {
    case "ok":
      return "ok";
    case "error":
      return "failed";
    case "cancelled":
      return "cancelled";
    case "denied":
      return NOT_RUN_TEXTS.has(content) ? "skipped" : "denied";
  }
}

/** One tool call in the activity list. */
export interface ToolActivityEntry {
  /** The id of the tool row. */
  id: string;
  /** The key of the tool run block that shows the call, or null when no block does (an answered question). */
  runKey: string | null;
  label: string;
  /** What the call worked on: the path, query or url, or null. */
  target: string | null;
  outcome: ActivityOutcome;
  /** The file a successful write tool call wrote, so the row can open it. Null for any other call. */
  writtenPath: string | null;
  timestamp: number;
}

/**
 * Every tool call in a conversation, newest first. Built from the tool rows and their records; a row with no record
 * (damaged) is left out. `serverNameOf` names an MCP tool's server, when the caller knows it.
 */
export function toolActivityOf(
  messages: readonly Message[],
  serverNameOf: (name: string) => string | undefined = () => undefined,
): ToolActivityEntry[] {
  const runKeyOf = new Map<string, string>();
  for (const item of groupToolRuns(messages)) {
    if (item.kind !== "run") continue;
    for (const round of item.rounds) {
      for (const row of round.rows) runKeyOf.set(row.id, item.key);
    }
  }

  const entries = messages.flatMap((message): ToolActivityEntry[] => {
    const record = message.toolRecord;
    if (message.role !== "tool" || !record) return [];
    return [
      {
        id: message.id,
        runKey: runKeyOf.get(message.id) ?? null,
        label: toolLabel(record.name, serverNameOf(record.name)),
        target: toolTargetSummary(record.arguments),
        outcome: activityOutcomeOf(record, message.content),
        writtenPath: writtenFilePath(message),
        timestamp: message.timestamp,
      },
    ];
  });
  return entries.reverse();
}
