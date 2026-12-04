import type { FluentIcon } from "@fluentui/react-icons";
import {
  ChevronDownRegular,
  ChevronUpRegular,
  ClockRegular,
  WrenchRegular,
} from "@fluentui/react-icons";
import { useId, useState } from "react";
import { useToolStore } from "../../../stores/toolStore";
import type { Message } from "../../../types";
import { toolRowImage } from "../../../utils/toolImage";
import {
  approvalText,
  prettyArguments,
  toolLineText,
  toolStatusText,
  toolTargetSummary,
} from "../../../utils/toolLines";
import { Meta } from "../../ui/Typography/Typography";
import { ToolImagePreview } from "../ToolImagePreview/ToolImagePreview";
import "./ToolCallRow.css";

interface ToolCallRowProps {
  /** A `tool` row: the result of one tool call, with its record. */
  message: Message;
  /** The row is in a Dispatch conversation, so an approval for the rest of it names the conversation. */
  inDispatch?: boolean;
}

/** Label of a row whose record is missing or damaged. Its result still shows in the details. */
const UNKNOWN_TOOL = "Tool result";

/** The icon of a call, for the tools that have their own. Every other tool shows the wrench. */
const TOOL_ICONS = new Map<string, FluentIcon>([["system_info", ClockRegular]]);

/** The icon of a call: its own icon, else the wrench. */
function toolIconOf(name: string): FluentIcon {
  return TOOL_ICONS.get(name) ?? WrenchRegular;
}

/**
 * One call inside a tool run block: the tool, what it worked on and the outcome. Collapsed by default;
 * opening it shows the exact arguments, how the call was approved, the result and any image it looked at.
 * A row has no actions: it cannot be copied, retried or deleted on its own.
 */
export default function ToolCallRow({ message, inDispatch = false }: ToolCallRowProps) {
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
    <div className="tool-call-row">
      <button
        type="button"
        className="tool-call-row__toggle"
        aria-expanded={expanded}
        aria-controls={detailId}
        onClick={() => setExpanded((open) => !open)}
      >
        <ToolIcon className="tool-call-row__icon" aria-hidden />
        <Meta className="tool-call-row__label">{label}</Meta>
        {target && <Meta className="tool-call-row__target">{target}</Meta>}
        {status && (
          <Meta
            className={
              status.warning
                ? "tool-call-row__status tool-call-row__status--warning"
                : "tool-call-row__status"
            }
          >
            {status.text}
          </Meta>
        )}
        {expanded ? <ChevronUpRegular aria-hidden /> : <ChevronDownRegular aria-hidden />}
      </button>

      {expanded && (
        <div id={detailId} className="tool-call-row__details">
          {image && <ToolImagePreview image={image} />}
          {record && (
            <>
              <Meta>Arguments</Meta>
              <pre className="tool-call-row__code">{prettyArguments(record.arguments)}</pre>
              <Meta>Approval: {approvalText(record.approval, inDispatch)}</Meta>
            </>
          )}
          <Meta>Result</Meta>
          <pre className="tool-call-row__code tool-call-row__result">{message.content}</pre>
          {record?.truncated && <Meta>The result was cut short to fit the size limit.</Meta>}
        </div>
      )}
    </div>
  );
}
