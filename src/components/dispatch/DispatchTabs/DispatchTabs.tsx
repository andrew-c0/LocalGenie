import { Button, CounterBadge, Tab, TabList } from "@fluentui/react-components";
import { ClockRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import type { DispatchTask } from "../../../types";
import {
  type DispatchLandingTab,
  isLandingTab,
  scheduledNeedingYou,
  tasksOfTab,
} from "../../../utils/dispatchTabs";
import { Flex } from "../../ui/Flex/Flex";
import { RecentDispatch } from "../RecentDispatch/RecentDispatch";

interface DispatchTabsProps {
  /** Every Dispatch conversation, newest first. Each tab lists its own part of them. */
  tasks: DispatchTask[];
  tab: DispatchLandingTab;
  onTabChange: (tab: DispatchLandingTab) => void;
}

/**
 * The landing's two tabs over the conversation list. Conversations lists the ones started by hand. Scheduled lists the
 * ones a schedule started, with a count when one waits for the user, and a button to the schedules. The search in the
 * list filters within the tab shown.
 */
export function DispatchTabs({ tasks, tab, onTabChange }: DispatchTabsProps) {
  const navigate = useNavigate();
  const waiting = scheduledNeedingYou(tasks);
  const scheduled = tab === "scheduled";

  return (
    <Flex direction="column" gap="s">
      <TabList
        aria-label="Dispatch conversations"
        selectedValue={tab}
        onTabSelect={(_, data) => {
          if (isLandingTab(data.value)) onTabChange(data.value);
        }}
      >
        <Tab value="conversations">Conversations</Tab>
        <Tab value="scheduled">
          Scheduled
          {waiting > 0 && (
            <CounterBadge
              count={waiting}
              size="small"
              color="important"
              aria-label={`${waiting} scheduled waiting for you`}
            />
          )}
        </Tab>
      </TabList>

      {scheduled && (
        <Flex justify="end">
          <Button
            appearance="secondary"
            icon={<ClockRegular />}
            onClick={() => navigate("/dispatch/schedules")}
          >
            Manage schedules
          </Button>
        </Flex>
      )}

      {/* Keyed by the tab, so a search or page of one tab does not carry over to the other. */}
      <RecentDispatch
        key={tab}
        tasks={tasksOfTab(tasks, tab)}
        emptyMessage={scheduled ? "No scheduled runs yet" : undefined}
      />
    </Flex>
  );
}
