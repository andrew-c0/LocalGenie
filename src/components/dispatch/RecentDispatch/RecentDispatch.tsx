import { SearchBox } from "@fluentui/react-components";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatchTitles } from "../../../hooks/useDispatchTitles";
import { useNow } from "../../../hooks/useNow";
import type { DispatchTask } from "../../../types";
import { filterDispatchTasks, normalizeQuery } from "../../../utils/dispatchSearch";
import { isBusy } from "../../../utils/dispatchTask";
import { Flex } from "../../ui/Flex/Flex";
import { PagedList } from "../../ui/PagedList/PagedList";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { NoMatchingConversations } from "../NoMatchingConversations/NoMatchingConversations";
import { TaskRow } from "./TaskRow";
import "./RecentDispatch.css";

interface RecentDispatchProps {
  /** Newest first. The tab's conversations: the caller splits them. */
  tasks: DispatchTask[];
  /** What to show when the tab has no conversations. When not given, the list shows nothing. */
  emptyMessage?: string;
}

/**
 * The Dispatch conversations of one landing tab, 10 to a page, with a search over their titles and first messages. A
 * row opens its conversation. A new query starts the list on its first page.
 */
export function RecentDispatch({ tasks, emptyMessage }: RecentDispatchProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const titles = useDispatchTitles();
  // The relative times refresh every second while a turn works or waits, and stay as they are otherwise.
  const now = useNow(tasks.some((task) => isBusy(task.status)));
  const needle = normalizeQuery(query);
  const shown = filterDispatchTasks(tasks, query, titles);
  const noMatch = needle !== "" && shown.length === 0;
  // The empty message shows only for a tab with no conversations at all, not for a search that finds none.
  const emptyText = tasks.length === 0 ? emptyMessage : undefined;

  return (
    <Flex className="recent-dispatch" direction="column" gap="s">
      {tasks.length > 0 && (
        <SearchBox
          className="recent-dispatch__search"
          size="medium"
          placeholder="Search conversations"
          aria-label="Search conversations"
          value={query}
          onChange={(_, data) => setQuery(data.value)}
        />
      )}
      {emptyText && <StateBlock message={emptyText} />}
      {!emptyText && noMatch && (
        <NoMatchingConversations query={query} onClear={() => setQuery("")} />
      )}
      {!emptyText && !noMatch && (
        // Keyed by the query, so a new search starts on page 1.
        <PagedList
          key={needle}
          title="Recent conversations"
          items={shown}
          ariaLabel="Recent Dispatch conversation pages"
          getKey={(task) => task.id}
          renderItem={(task) => (
            <TaskRow task={task} now={now} onOpen={() => navigate(`/dispatch/${task.id}`)} />
          )}
        />
      )}
    </Flex>
  );
}
