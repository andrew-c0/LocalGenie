import { Button } from "@fluentui/react-components";
import { ClockRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { useDispatchScheduleStore } from "../../../stores/dispatchScheduleStore";
import { describeScheduleTime } from "../../../utils/dispatchSchedule";
import { errorMessage } from "../../../utils/errorMessage";
import { upcomingRunsOf } from "../../../utils/overviewSchedules";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../ui/Flex/Flex";
import { SectionTitle } from "../../ui/Typography/Typography";
import { SideRow } from "../SideRow/SideRow";

/**
 * The next scheduled runs, soonest first, with a link to the schedules. Hidden when no schedule runs next; a failed read
 * of the schedules is shown as a message, not as an empty list.
 */
export function ComingUp() {
  const navigate = useNavigate();
  const schedules = useDispatchScheduleStore((s) => s.schedules);
  const loadError = useDispatchScheduleStore((s) => s.loadError);
  const upcoming = upcomingRunsOf(schedules);
  if (upcoming.length === 0 && loadError === null) return null;
  const now = Date.now();

  return (
    <Flex as="section" direction="column" gap="s" aria-label="Coming up">
      <Flex align="center" justify="between" gap="s">
        <SectionTitle>Coming up</SectionTitle>
        <Button appearance="subtle" onClick={() => navigate("/dispatch/schedules")}>
          Schedules
        </Button>
      </Flex>
      {loadError !== null && (
        <ErrorBanner message={`Could not read the schedules. ${errorMessage(loadError)}`} />
      )}
      {upcoming.map(({ schedule, at }) => (
        <SideRow
          key={schedule.id}
          icon={<ClockRegular />}
          title={schedule.name}
          fact={describeScheduleTime(at, now)}
          onOpen={() => navigate(`/dispatch/schedules?schedule=${encodeURIComponent(schedule.id)}`)}
        />
      ))}
    </Flex>
  );
}
