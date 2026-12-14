import { useNavigate } from "react-router-dom";
import type { RecentActivityState } from "../../../pages/OverviewPage/useRecentActivity";
import { errorMessage } from "../../../utils/errorMessage";
import { activityGroupsOf } from "../../../utils/overviewActivity";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../ui/Flex/Flex";
import { Meta, SectionTitle } from "../../ui/Typography/Typography";
import { ActivityRow } from "../ActivityRow/ActivityRow";

interface RecentActivityProps {
  state: RecentActivityState;
}

/**
 * What finished recently, one line each, grouped under Today, Yesterday and the dates. Hidden while it reads and when
 * there is nothing; a failed read is a message. Each row opens the thing it is about.
 */
export function RecentActivity({ state }: RecentActivityProps) {
  const navigate = useNavigate();
  if (state.status === "loading") return null;
  if (state.status === "error") {
    return (
      <Flex direction="column" gap="s" as="section" aria-label="Recent activity">
        <SectionTitle>Recent activity</SectionTitle>
        <ErrorBanner message={`Could not read recent activity. ${errorMessage(state.error)}`} />
      </Flex>
    );
  }
  if (state.items.length === 0) return null;

  const now = Date.now();
  const groups = activityGroupsOf(state.items, now);
  return (
    <Flex direction="column" gap="m" as="section" aria-label="Recent activity">
      <SectionTitle>Recent activity</SectionTitle>
      {groups.map((group) => (
        <Flex key={group.key} direction="column" gap="xs">
          <Meta as="h3">{group.label}</Meta>
          {group.items.map((item) => (
            <ActivityRow key={item.id} item={item} onOpen={() => navigate(item.route)} />
          ))}
        </Flex>
      ))}
    </Flex>
  );
}
