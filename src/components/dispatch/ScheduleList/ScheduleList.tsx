import type { DispatchSchedule } from "../../../types";
import { Flex } from "../../ui/Flex/Flex";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { ScheduleRow } from "../ScheduleRow/ScheduleRow";

interface ScheduleListProps {
  /** Oldest first. */
  schedules: DispatchSchedule[];
  onToggle: (schedule: DispatchSchedule, enabled: boolean) => void;
  onRunNow: (schedule: DispatchSchedule) => void;
  onEdit: (schedule: DispatchSchedule) => void;
  onDelete: (schedule: DispatchSchedule) => void;
}

/** The loaded schedules as rows, or an empty state that says what a schedule does. */
export function ScheduleList({
  schedules,
  onToggle,
  onRunNow,
  onEdit,
  onDelete,
}: ScheduleListProps) {
  if (schedules.length === 0) {
    return (
      <StateBlock
        icon="⏱"
        message="No schedules yet. Add one to start a Dispatch conversation on a timer, with its goal and skills."
      />
    );
  }
  // The relative times are read once per render; a change in the list re-renders them.
  const now = Date.now();
  return (
    <Flex direction="column" gap="none">
      {schedules.map((schedule) => (
        <ScheduleRow
          key={schedule.id}
          schedule={schedule}
          now={now}
          onToggle={(enabled) => onToggle(schedule, enabled)}
          onRunNow={() => onRunNow(schedule)}
          onEdit={() => onEdit(schedule)}
          onDelete={() => onDelete(schedule)}
        />
      ))}
    </Flex>
  );
}
