import { Button, Tooltip } from "@fluentui/react-components";
import { OpenRegular } from "@fluentui/react-icons";
import type { ToolActivityEntry } from "../../../utils/dispatchToolActivity";
import { ACTIVITY_OUTCOME_LABEL, isWarningOutcome } from "../../../utils/dispatchToolActivity";
import { formatTimeOfDay } from "../../../utils/format";
import { openWrittenFileOrToast } from "../../ToolRun/WrittenFileActions/openWrittenFileOrToast";
import { Flex } from "../../ui/Flex/Flex";
import { Body, Meta } from "../../ui/Typography/Typography";
import { focusToolRun } from "./focusToolRun";

interface ToolActivityRowProps {
  entry: ToolActivityEntry;
  /** Called after the call is shown in the transcript. */
  onShown: () => void;
}

/**
 * One tool call in the activity list: the tool, what it worked on, the outcome and the time. A call drawn in the
 * transcript scrolls to it on click; a question has no block to show, so its row is disabled. A successful write
 * has a button beside the row that opens the file. It is a sibling of the row, not inside it, so its click never
 * reaches the row's scroll.
 */
export function ToolActivityRow({ entry, onShown }: ToolActivityRowProps) {
  const { runKey, writtenPath } = entry;
  const outcomeClass = isWarningOutcome(entry.outcome)
    ? "tool-activity__outcome tool-activity__outcome--warning"
    : "tool-activity__outcome";
  return (
    <Flex align="center" gap="xs">
      <button
        type="button"
        className="tool-activity__row flex-grow"
        disabled={runKey === null}
        title={
          runKey === null
            ? "Asked as a question in the conversation"
            : "Show this call in the conversation"
        }
        onClick={() => {
          if (runKey !== null && focusToolRun(runKey)) onShown();
        }}
      >
        <Body as="span" className="tool-activity__label">
          {entry.label}
        </Body>
        {entry.target && (
          <Meta as="span" className="tool-activity__target">
            {entry.target}
          </Meta>
        )}
        <Meta as="span" className={outcomeClass}>
          {ACTIVITY_OUTCOME_LABEL[entry.outcome]}
        </Meta>
        <Meta as="span" className="tool-activity__time">
          {formatTimeOfDay(entry.timestamp)}
        </Meta>
      </button>
      {writtenPath && (
        <Tooltip content="Open file" relationship="label">
          <Button
            appearance="subtle"
            size="small"
            icon={<OpenRegular />}
            aria-label="Open file"
            onClick={() => void openWrittenFileOrToast(writtenPath)}
          />
        </Tooltip>
      )}
    </Flex>
  );
}
