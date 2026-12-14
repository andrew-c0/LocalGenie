import { ClockRegular, PinRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { ageLabel } from "../../../utils/dispatchTime";
import { ItemRow } from "../ItemRow/ItemRow";
import { StatusIcon } from "../StatusIcon/StatusIcon";

interface ConversationItemProps {
  entry: ConversationEntry;
  /** The time the relative time is read against (epoch ms). */
  now: number;
  onOpen: () => void;
  /** The conversation's menu, at the row's right. */
  menu: ReactNode;
}

/**
 * A conversation as one line: a pin or clock mark, the title, its status icon and its time, then the menu. The title is
 * cut with an ellipsis; the full title is in its tooltip.
 */
export function ConversationItem({ entry, now, onOpen, menu }: ConversationItemProps) {
  return (
    <ItemRow
      title={entry.title}
      icon={markOf(entry)}
      badge={entry.status ? <StatusIcon status={entry.status} /> : undefined}
      fact={ageLabel(entry.updatedAt, now)}
      onOpen={onOpen}
      trailing={menu}
    />
  );
}

/** The mark before a pinned conversation's title, or before one a schedule started. None for other conversations. */
function markOf(entry: ConversationEntry): ReactNode {
  if (entry.pinned) {
    return (
      <span role="img" aria-label="Pinned" title="Pinned">
        <PinRegular aria-hidden="true" />
      </span>
    );
  }
  if (entry.scheduleId !== null) {
    return (
      <span role="img" aria-label="Started by a schedule" title="Started by a schedule">
        <ClockRegular aria-hidden="true" />
      </span>
    );
  }
  return undefined;
}
