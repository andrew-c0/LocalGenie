import type { ReactNode } from "react";
import { useState } from "react";
import { groupByDate } from "../../../utils/conversationDates";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { clampPage, pageOf } from "../../../utils/pagination";
import { ConversationItem } from "../ConversationItem/ConversationItem";
import { Flex } from "../Flex/Flex";
import { Pager } from "../Pager/Pager";
import { BodyStrong } from "../Typography/Typography";

/** Conversations to a page in a history list. */
export const HISTORY_PAGE_SIZE = 20;

interface ConversationDateListProps {
  /** Newest first. The caller has filtered them. */
  entries: ConversationEntry[];
  onOpen: (entry: ConversationEntry) => void;
  renderMenu: (entry: ConversationEntry) => ReactNode;
}

/**
 * A history list: one page of conversations at a time, each page under date headings (Today, Yesterday, This week, then
 * the months). The page is kept here; the caller keys the list by its search and filter, so a new one starts on page 1.
 */
export function ConversationDateList({ entries, onOpen, renderMenu }: ConversationDateListProps) {
  const [page, setPage] = useState(1);
  const now = Date.now();
  const current = clampPage(page, entries.length, HISTORY_PAGE_SIZE);
  const groups = groupByDate(pageOf(entries, current, HISTORY_PAGE_SIZE), (e) => e.updatedAt, now);

  return (
    <Flex direction="column" gap="m">
      {groups.map((group) => (
        <section key={group.key} className="conversation-date-list__group">
          <BodyStrong as="h3" className="conversation-date-list__heading">
            {group.label}
          </BodyStrong>
          <Flex direction="column" gap="xs">
            {group.items.map((entry) => (
              <ConversationItem
                key={entry.id}
                entry={entry}
                now={now}
                onOpen={() => onOpen(entry)}
                menu={renderMenu(entry)}
              />
            ))}
          </Flex>
        </section>
      ))}
      <Pager
        page={current}
        total={entries.length}
        pageSize={HISTORY_PAGE_SIZE}
        onPageChange={setPage}
        ariaLabel="Conversation pages"
      />
    </Flex>
  );
}
