import { Button, SearchBox } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { useState } from "react";
import { useMessageSearchIds } from "../../../hooks/useMessageSearchIds";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { filterConversations, normalizeQuery } from "../../../utils/conversationHistory";
import { ConversationDateList } from "../ConversationDateList/ConversationDateList";
import { Flex } from "../Flex/Flex";
import type { SegmentedOption } from "../SegmentedControl/SegmentedControl";
import { SegmentedControl } from "../SegmentedControl/SegmentedControl";
import { StateBlock } from "../StateBlock/StateBlock";
import { Body, Meta } from "../Typography/Typography";
import "./ConversationHistory.css";

/** The search found nothing: the query, and a button that clears it. */
function noMatchOf(query: string, onClear: () => void): ReactNode {
  return (
    <Flex align="center" gap="s" wrap>
      <Body>{`No conversations match "${query.trim()}".`}</Body>
      <Button appearance="secondary" onClick={onClear}>
        Clear search
      </Button>
    </Flex>
  );
}

interface ConversationHistoryProps<F extends string> {
  /** Every conversation, newest first. */
  entries: ConversationEntry[];
  /** The filter buttons. The first one is the default. */
  filters: readonly SegmentedOption<F>[];
  /** True when a conversation is shown under a filter. */
  keeps: (entry: ConversationEntry, filter: F) => boolean;
  onOpen: (entry: ConversationEntry) => void;
  renderMenu: (entry: ConversationEntry) => ReactNode;
  /** Shown when there are no conversations at all. */
  emptyMessage: string;
  /** Shown when the filter keeps none of them and no search is typed. */
  filterEmptyMessage: string;
}

/**
 * The history of a kind of conversation: a search over titles and message text, the filter buttons, then the
 * conversations grouped by date a page at a time. A search or filter with no match says so, with a way to clear it.
 */
export function ConversationHistory<F extends string>({
  entries,
  filters,
  keeps,
  onOpen,
  renderMenu,
  emptyMessage,
  filterEmptyMessage,
}: ConversationHistoryProps<F>) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<F>(filters[0].value);
  const needle = normalizeQuery(query);
  const messageSearch = useMessageSearchIds(query);
  const shown = filterConversations(
    entries,
    query,
    (entry) => keeps(entry, filter),
    messageSearch.sessionIds,
  );

  let content: ReactNode;
  if (entries.length === 0) {
    content = <StateBlock message={emptyMessage} />;
  } else if (shown.length === 0) {
    content =
      needle === "" ? (
        <StateBlock message={filterEmptyMessage} />
      ) : (
        noMatchOf(query, () => setQuery(""))
      );
  } else {
    // Keyed by the search and the filter, so a new one starts on the first page.
    content = (
      <ConversationDateList
        key={`${needle}|${filter}`}
        entries={shown}
        onOpen={onOpen}
        renderMenu={renderMenu}
      />
    );
  }

  return (
    <Flex direction="column" gap="m">
      <Flex align="center" gap="s" wrap className="conversation-history__toolbar">
        <SearchBox
          placeholder="Search titles and messages"
          aria-label="Search conversations"
          value={query}
          onChange={(_, data) => setQuery(data.value)}
        />
        <SegmentedControl
          options={filters}
          value={filter}
          onChange={setFilter}
          aria-label="Filter conversations"
        />
      </Flex>
      {messageSearch.failed && needle !== "" && (
        <Meta>
          Message text could not be searched. Titles and loaded messages are still matched.
        </Meta>
      )}
      {content}
    </Flex>
  );
}
