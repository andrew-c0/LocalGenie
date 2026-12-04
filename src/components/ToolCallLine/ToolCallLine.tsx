import type { FluentIcon } from "@fluentui/react-icons";
import {
  ChevronDownRegular,
  ChevronUpRegular,
  ClockRegular,
  WrenchRegular,
} from "@fluentui/react-icons";
import { useId, useState } from "react";
import { useToolStore } from "../../stores/toolStore";
import type { Message } from "../../types";
import { toolRowImage } from "../../utils/toolImage";
import {
  approvalText,
  prettyArguments,
  toolLineText,
  toolStatusText,
  toolTargetSummary,
} from "../../utils/toolLines";
import { Meta } from "../ui/Typography/Typography";
import { ToolImagePreview } from "./ToolImagePreview/ToolImagePreview";
import "./ToolCallLine.css";

interface ToolCallLineProps {
  /** A `tool` row: the result of one tool call, with its record. */
  message: Message;
  /** The row is in a Dispatch conversation, so an approval for the rest of it names the conversation. */
  inDispatch?: boolean;
}

/** Label of a row whose record is missing or damaged. Its result still shows in the details. */
const UNKNOWN_TOOL = "Tool result";

/** The icon of a tool's line, for the tools that have their own. Every other tool shows the wrench. */
const TOOL_ICONS = new Map<string, FluentIcon>([["system_info", ClockRegular]]);

/** The icon of a tool's line: its own icon, else the wrench. */
function toolIconOf(name: string): FluentIcon {
  return TOOL_ICONS.get(name) ?? WrenchRegular;
}

/**
 * A muted line for one tool call, between the messages. It shows the tool, what it worked on and the
 * outcome. Collapsed by default; opening it shows the exact arguments, how the call was approved and the
 * result. A tool line has no actions: it cannot be copied, retried or deleted on its own.
 */
export default function ToolCallLine({ message, inDispatch = false }: ToolCallLineProps) {
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const record = message.toolRecord;
  // The server's name, for an MCP tool; the tool may be gone from the list, then the slug is shown.
  const serverName = useToolStore((s) =>
    record ? s.tools.find((tool) => tool.name === record.name)?.serverName : undefined,
  );

  const label = record ? toolLineText(record.name, serverName) : UNKNOWN_TOOL;
  const target = record ? toolTargetSummary(record.arguments) : null;
  const status = record ? toolStatusText(record.status, record.durationMs) : null;
  const image = toolRowImage(message);
  const ToolIcon = toolIconOf(record?.name ?? "");

  return (
    <div className="tool-call">
      <button
        type="button"
        className="tool-call__toggle"
        aria-expanded={expanded}
        aria-controls={detailId}
        onClick={() => setExpanded((open) => !open)}
      >
        <ToolIcon className="tool-call__icon" aria-hidden />
        <Meta>{label}</Meta>
        {target && <Meta className="tool-call__target">{target}</Meta>}
        {status && (
          <Meta
            className={
              status.warning ? "tool-call__status tool-call__status--warning" : "tool-call__status"
            }
          >
            {status.text}
          </Meta>
        )}
        {expanded ? <ChevronUpRegular aria-hidden /> : <ChevronDownRegular aria-hidden />}
      </button>

      {expanded && (
        <div id={detailId} className="tool-call__details">
          {image && <ToolImagePreview image={image} />}
          {record && (
            <>
              <Meta>Arguments</Meta>
              <pre className="tool-call__code">{prettyArguments(record.arguments)}</pre>
              <Meta>Approval: {approvalText(record.approval, inDispatch)}</Meta>
            </>
          )}
          <Meta>Result</Meta>
          <pre className="tool-call__code tool-call__result">{message.content}</pre>
          {record?.truncated && <Meta>The result was cut short to fit the size limit.</Meta>}
        </div>
      )}
    </div>
  );
}
