import { ClockRegular } from "@fluentui/react-icons";
import type { DispatchSchedule } from "../../../types";
import type { ScheduleState } from "../../../utils/scheduleRuns";
import { nextRunLabel } from "../../../utils/scheduleRuns";
import { Flex } from "../../ui/Flex/Flex";
import { StatusIcon } from "../../ui/StatusIcon/StatusIcon";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import "./ScheduleCard.css";

interface ScheduleCardProps {
  schedule: DispatchSchedule;
  state: ScheduleState;
  /** The time the next run is read against (epoch ms). */
  now: number;
  onOpen: () => void;
}

/**
 * A schedule on the Dispatch landing: a clock mark, its name, its status icon and, beside it, when it next runs or, for
 * a run that waits for the user, what to do. The whole card is one button.
 */
export function ScheduleCard({ schedule, state, now, onOpen }: ScheduleCardProps) {
  const needsYou = state.status === "needs_you";
  return (
    <button
      type="button"
      className={needsYou ? "schedule-card schedule-card--needs-you" : "schedule-card"}
      onClick={onOpen}
    >
      <Flex align="center" gap="s">
        <span className="schedule-card__icon" aria-hidden="true">
          <ClockRegular />
        </span>
        <BodyStrong as="span" truncate title={schedule.name}>
          {schedule.name}
        </BodyStrong>
      </Flex>
      <Flex align="center" gap="s" wrap>
        <StatusIcon status={state.status} />
        <Meta as="span">
          {needsYou ? "Open the run to answer it" : nextRunLabel(schedule, now)}
        </Meta>
      </Flex>
    </button>
  );
}
