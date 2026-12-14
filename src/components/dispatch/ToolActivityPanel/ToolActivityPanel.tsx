import type { ToolActivityEntry } from "../../../utils/dispatchToolActivity";
import { Meta } from "../../ui/Typography/Typography";
import { ToolActivityRow } from "./ToolActivityRow";
import "./ToolActivityPanel.css";

interface ToolActivityPanelProps {
  /** Newest first. */
  entries: readonly ToolActivityEntry[];
  /** Called after a call is shown in the transcript, so the panel can close over it. */
  onShown: () => void;
}

/**
 * Every tool call in the conversation. A row names the tool, what it worked on, the outcome and the time; a row whose
 * call is drawn in the transcript scrolls to it and highlights it.
 */
export function ToolActivityPanel({ entries, onShown }: ToolActivityPanelProps) {
  if (entries.length === 0) return <Meta>No tool calls yet.</Meta>;
  return (
    <ul className="tool-activity__list">
      {entries.map((entry) => (
        <li key={entry.id}>
          <ToolActivityRow entry={entry} onShown={onShown} />
        </li>
      ))}
    </ul>
  );
}
