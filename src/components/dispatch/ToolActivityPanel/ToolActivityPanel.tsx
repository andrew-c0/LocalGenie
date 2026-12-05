import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
} from "@fluentui/react-components";
import type { ToolActivityEntry } from "../../../utils/dispatchToolActivity";
import { Meta } from "../../ui/Typography/Typography";
import { ToolActivityRow } from "./ToolActivityRow";
import "./ToolActivityPanel.css";

interface ToolActivityPanelProps {
  /** Newest first. */
  entries: readonly ToolActivityEntry[];
}

/**
 * Every tool call in the conversation, collapsed until opened. A row names the tool, what it worked on, the outcome
 * and the time; a row whose call is drawn in the transcript scrolls to it and highlights it.
 */
export function ToolActivityPanel({ entries }: ToolActivityPanelProps) {
  return (
    <Accordion collapsible>
      <AccordionItem value="tool-activity">
        <AccordionHeader>{`Tool activity (${entries.length})`}</AccordionHeader>
        <AccordionPanel>
          {entries.length === 0 ? (
            <Meta>No tool calls yet.</Meta>
          ) : (
            <ul className="tool-activity__list">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <ToolActivityRow entry={entry} />
                </li>
              ))}
            </ul>
          )}
        </AccordionPanel>
      </AccordionItem>
    </Accordion>
  );
}
