import { Button } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { ConversationItem } from "../../ui/ConversationItem/ConversationItem";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import { DispatchConversationMenu } from "../DispatchConversationMenu/DispatchConversationMenu";

/** The runs a list shows at first, and how many more each "Show more" adds. */
export const RUN_PAGE_SIZE = 5;

interface ScheduleRunListProps {
  /** The conversations a schedule started (or the runs of deleted schedules), newest first. */
  runs: ConversationEntry[];
  /** The time the relative times are read against (epoch ms). */
  now: number;
}

/**
 * The conversations a schedule started, newest first, each a line that opens it and has its rename menu. A few show at
 * first; "Show more" adds the next ones, so a long history does not render all at once.
 */
export function ScheduleRunList({ runs, now }: ScheduleRunListProps) {
  const navigate = useNavigate();
  const [shownCount, setShownCount] = useState(RUN_PAGE_SIZE);

  let body: ReactNode;
  if (runs.length === 0) {
    body = <Meta>No conversation yet. The runs appear here.</Meta>;
  } else {
    const remaining = runs.length - shownCount;
    body = (
      <Flex direction="column" gap="xs">
        {runs.slice(0, shownCount).map((run) => (
          <ConversationItem
            key={run.id}
            entry={run}
            now={now}
            onOpen={() => navigate(`/dispatch/${encodeURIComponent(run.id)}`)}
            menu={<DispatchConversationMenu entry={run} />}
          />
        ))}
        {remaining > 0 && (
          <Button
            appearance="subtle"
            size="small"
            onClick={() => setShownCount((count) => count + RUN_PAGE_SIZE)}
          >
            {`Show ${Math.min(remaining, RUN_PAGE_SIZE)} more`}
          </Button>
        )}
      </Flex>
    );
  }

  return (
    <Flex direction="column" gap="s">
      <BodyStrong as="h4">{`Runs (${runs.length})`}</BodyStrong>
      {body}
    </Flex>
  );
}
