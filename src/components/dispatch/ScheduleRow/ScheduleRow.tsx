import { Button, Switch } from "@fluentui/react-components";
import type { DispatchSchedule } from "../../../types";
import {
  describeRecurrence,
  describeScheduleTime,
  parseRecurrence,
} from "../../../utils/dispatchSchedule";
import { conversationKeepLabel } from "../../../utils/scheduledRun";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import "./ScheduleRow.css";

interface ScheduleRowProps {
  schedule: DispatchSchedule;
  /** The time the row's relative times are read against (epoch ms). */
  now: number;
  /** Turns the schedule on or off. */
  onToggle: (enabled: boolean) => void;
  onRunNow: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * One schedule on the Schedules page: its name, its goal on one line, what it repeats, when it next runs, what its last
 * run did, and the on switch with Run now, Edit and Delete.
 */
export function ScheduleRow({
  schedule,
  now,
  onToggle,
  onRunNow,
  onEdit,
  onDelete,
}: ScheduleRowProps) {
  const recurrence = parseRecurrence(schedule.recurrence);
  const repeats = recurrence ? describeRecurrence(recurrence) : "Repeat setting cannot be read";

  return (
    <Flex align="center" gap="m" className="schedule-row">
      <Flex direction="column" gap="xxs" grow className="schedule-row__text">
        <BodyStrong>{schedule.name}</BodyStrong>
        <Meta className="schedule-row__goal" title={schedule.goal}>
          {schedule.goal}
        </Meta>
        <Meta>{`${repeats} · ${nextRunLabel(schedule, now)}`}</Meta>
        <Meta>{conversationKeepLabel(schedule.sameConversation, schedule.useHistory)}</Meta>
        {schedule.lastRunAt !== null && schedule.lastOutcome && (
          <Meta>{`Last run ${describeScheduleTime(schedule.lastRunAt, now)}. ${schedule.lastOutcome}`}</Meta>
        )}
      </Flex>
      <Switch
        aria-label={`Run ${schedule.name} on schedule`}
        label={schedule.enabled ? "On" : "Off"}
        checked={schedule.enabled}
        onChange={(_, data) => onToggle(data.checked)}
      />
      <Button size="small" appearance="secondary" onClick={onRunNow}>
        Run now
      </Button>
      <Button size="small" appearance="secondary" onClick={onEdit}>
        Edit
      </Button>
      <Button size="small" appearance="secondary" onClick={onDelete}>
        Delete
      </Button>
    </Flex>
  );
}

/** The next run in words: when it is due, or that the schedule is off, or that none is set yet. */
function nextRunLabel(schedule: DispatchSchedule, now: number): string {
  if (!schedule.enabled) return "Off: no runs";
  if (schedule.nextRunAt === null) return "Next run not set yet";
  return `Next run ${describeScheduleTime(schedule.nextRunAt, now)}`;
}
