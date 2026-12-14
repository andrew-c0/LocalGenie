import { Button } from "@fluentui/react-components";
import { ClockRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatchScheduleStore } from "../../../stores/dispatchScheduleStore";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import {
  landingSchedulesOf,
  runsOfSchedule,
  scheduleOpenPathOf,
  scheduleStateOf,
} from "../../../utils/scheduleRuns";
import { CardGrid } from "../../ui/CardGrid/CardGrid";
import { Flex } from "../../ui/Flex/Flex";
import { LocalLoadStatus } from "../../ui/LocalLoadStatus/LocalLoadStatus";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { SectionTitle } from "../../ui/Typography/Typography";
import { ScheduleCard } from "../ScheduleCard/ScheduleCard";

interface LandingSchedulesProps {
  /** Every Dispatch conversation as an entry: the runs of each schedule are read from them. */
  entries: ConversationEntry[];
}

/**
 * The scheduled conversations on the landing: a card per schedule with its last run's state and its next run, at most four
 * in the order `landingSchedulesOf` gives, and a button to the schedules, which shows the rest. A card whose run waits for the user opens that run; any other opens its schedule.
 */
export function LandingSchedules({ entries }: LandingSchedulesProps) {
  const navigate = useNavigate();
  const schedules = useDispatchScheduleStore((s) => s.schedules);
  const loaded = useDispatchScheduleStore((s) => s.loaded);
  const loadError = useDispatchScheduleStore((s) => s.loadError);
  const load = useDispatchScheduleStore((s) => s.load);
  const now = Date.now();

  let content: ReactNode;
  if (!loaded) {
    content = (
      <LocalLoadStatus
        loaded={loaded}
        loadError={loadError}
        onRetry={() => void load()}
        loadingText="Loading schedules…"
        failedText="Could not load the schedules."
      />
    );
  } else if (schedules.length === 0) {
    content = (
      <StateBlock message="No schedules yet. Add one to start a conversation on a timer." />
    );
  } else {
    content = (
      <CardGrid>
        {landingSchedulesOf(schedules, entries).map((schedule) => {
          const runs = runsOfSchedule(entries, schedule.id);
          return (
            <ScheduleCard
              key={schedule.id}
              schedule={schedule}
              state={scheduleStateOf(schedule, runs)}
              now={now}
              onOpen={() => navigate(scheduleOpenPathOf(schedule.id, runs))}
            />
          );
        })}
      </CardGrid>
    );
  }

  return (
    <Flex as="section" direction="column" gap="s" aria-label="Scheduled">
      <Flex align="center" justify="between" gap="s" wrap>
        <SectionTitle>Scheduled</SectionTitle>
        <Button
          appearance="secondary"
          icon={<ClockRegular />}
          onClick={() => navigate("/dispatch/schedules")}
        >
          Manage schedules
        </Button>
      </Flex>
      {content}
    </Flex>
  );
}
