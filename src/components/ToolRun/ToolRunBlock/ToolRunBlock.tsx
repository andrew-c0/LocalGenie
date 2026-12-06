import { Spinner } from "@fluentui/react-components";
import { ChevronDownRegular, ChevronUpRegular, WrenchRegular } from "@fluentui/react-icons";
import { Fragment, useId, useState } from "react";
import type { RunningToolCall } from "../../../stores/toolJobStore";
import type { Message } from "../../../types";
import { formatDuration } from "../../../utils/format";
import { parseThinking } from "../../../utils/thinking";
import { displayMediaOf } from "../../../utils/toolMedia";
import {
  type ToolRound,
  type ToolRun,
  toolRunAnchor,
  toolRunCallCount,
  toolRunDurationMs,
  toolRunHeaderText,
  toolRunProblem,
} from "../../../utils/toolRuns";
import { toolSettingsName } from "../../../utils/toolSettingsNames";
import { writtenFilePath } from "../../../utils/writtenFile";
import { ThinkingBlock } from "../../chat/ThinkingBlock/ThinkingBlock";
import { Meta, Secondary } from "../../ui/Typography/Typography";
import { RunningToolRow } from "../RunningToolRow/RunningToolRow";
import ToolCallRow from "../ToolCallRow/ToolCallRow";
import { ToolResultItem } from "../ToolResultItem/ToolResultItem";
import { WrittenFileActions } from "../WrittenFileActions/WrittenFileActions";
import "./ToolRunBlock.css";

interface ToolRunBlockProps {
  run: ToolRun;
  /** The run is in a Dispatch conversation, so an approval for the rest of it names the conversation. */
  inDispatch?: boolean;
  /** The conversation is streaming the next step of this run. Shows a spinner in the header. */
  live?: boolean;
  /** The call of this run that is running now, if any. Its row shows under the header, and the header names it. */
  running?: RunningToolCall;
}

/**
 * The tool calls of a run of turns, drawn as one compact card under the conversation. The header says how
 * many tools were used, their total time and any call that did not complete. Collapsed by default; opening
 * it shows each round's reasoning and one row per call.
 */
export default function ToolRunBlock({
  run,
  inDispatch = false,
  live = false,
  running,
}: ToolRunBlockProps) {
  const [expanded, setExpanded] = useState(false);
  const bodyId = useId();

  const callCount = toolRunCallCount(run);
  const durationMs = toolRunDurationMs(run);
  const problem = toolRunProblem(run);

  return (
    <div
      id={toolRunAnchor(run.key)}
      className={expanded || running ? "tool-run" : "tool-run tool-run--collapsed"}
    >
      <button
        type="button"
        className="tool-run__toggle"
        aria-expanded={expanded}
        aria-controls={bodyId}
        onClick={() => setExpanded((open) => !open)}
      >
        <WrenchRegular className="tool-run__icon" aria-hidden />
        <Secondary className="tool-run__title">
          {running ? `Running ${toolSettingsName(running.toolName)}` : toolRunHeaderText(callCount)}
        </Secondary>
        {durationMs !== undefined && <Meta>{formatDuration(durationMs)}</Meta>}
        {problem && (
          <Meta className="tool-run__status tool-run__status--warning">{problem.text}</Meta>
        )}
        {live && <Spinner size="tiny" />}
        {expanded ? <ChevronUpRegular aria-hidden /> : <ChevronDownRegular aria-hidden />}
      </button>

      {running && <RunningToolRow call={running} />}

      {expanded && (
        <div id={bodyId} className="tool-run__body">
          {run.rounds.map((round) => (
            <RoundContent
              key={round.calling?.id ?? round.rows[0]?.id}
              round={round}
              inDispatch={inDispatch}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface RoundContentProps {
  round: ToolRound;
  inDispatch: boolean;
}

/**
 * One round of the run: the reasoning of its turn, then one row per call that has a result.
 */
function RoundContent({ round, inDispatch }: RoundContentProps) {
  return (
    <Fragment>
      {round.calling && <RoundThinking calling={round.calling} />}
      {round.rows.map((row) => {
        const writtenPath = writtenFilePath(row);
        return (
          <Fragment key={row.id}>
            <ToolCallRow message={row} inDispatch={inDispatch} />
            {writtenPath && <WrittenFileActions path={writtenPath} />}
            {displayMediaOf(row.toolRecord).map((file) => (
              <ToolResultItem key={file.id} file={file} />
            ))}
          </Fragment>
        );
      })}
    </Fragment>
  );
}

/** The reasoning of a calling turn. Empty when the turn has none. */
function RoundThinking({ calling }: { calling: Message }) {
  const reply = parseThinking(calling.content);
  if (!reply.thinking && !reply.thinkingOpen) return null;
  return <ThinkingBlock text={reply.thinking} live={reply.thinkingOpen} />;
}
