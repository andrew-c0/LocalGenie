import { useState } from "react";
import { useDispatchEntries } from "../../../hooks/useConversationEntries";
import { useDispatchSkillStore } from "../../../stores/dispatchSkillStore";
import type { DispatchSchedule, DispatchTask } from "../../../types";
import { clearNotesStateOf, lastTaskOf } from "../../../utils/scheduleNotes";
import {
  deletedScheduleRunsOf,
  runsOfSchedule,
  type ScheduleListState,
} from "../../../utils/scheduleRuns";
import { Flex } from "../../ui/Flex/Flex";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { DeletedScheduleRuns } from "../DeletedScheduleRuns/DeletedScheduleRuns";
import { ScheduleItem } from "../ScheduleItem/ScheduleItem";

interface ScheduleListProps {
  /** Oldest first. */
  schedules: DispatchSchedule[];
  /** The Dispatch conversations, to find the one each schedule's last run started (its notes). */
  tasks: DispatchTask[];
  /** Whether the schedule list has loaded, for telling deleted schedules apart. */
  listState: ScheduleListState;
  /** The schedule whose entry starts expanded, from the landing's card. */
  initialOpenId: string | null;
  onToggle: (schedule: DispatchSchedule, enabled: boolean) => void;
  onRunNow: (schedule: DispatchSchedule) => void;
  onEdit: (schedule: DispatchSchedule) => void;
  onClearNotes: (schedule: DispatchSchedule) => void;
  onDelete: (schedule: DispatchSchedule) => void;
}

/**
 * The schedules as an accordion, one item each, all starting collapsed except the one the landing opened. Below them,
 * the runs of deleted schedules when there are any.
 */
export function ScheduleList({
  schedules,
  tasks,
  listState,
  initialOpenId,
  onToggle,
  onRunNow,
  onEdit,
  onClearNotes,
  onDelete,
}: ScheduleListProps) {
  const entries = useDispatchEntries();
  const skills = useDispatchSkillStore((s) => s.skills);
  const [openIds, setOpenIds] = useState<string[]>(() => (initialOpenId ? [initialOpenId] : []));
  const now = Date.now();

  const setOpen = (id: string, open: boolean) => {
    setOpenIds((ids) => (open ? [...ids, id] : ids.filter((item) => item !== id)));
  };

  return (
    <Flex direction="column" gap="s">
      {schedules.length === 0 ? (
        <StateBlock
          icon="⏱"
          message="No schedules yet. Add one to start a Dispatch conversation on a timer, with its goal and skills."
        />
      ) : (
        schedules.map((schedule) => (
          <ScheduleItem
            key={schedule.id}
            schedule={schedule}
            runs={runsOfSchedule(entries, schedule.id)}
            skills={skills}
            now={now}
            open={openIds.includes(schedule.id)}
            onOpenChange={(open) => setOpen(schedule.id, open)}
            onToggle={(enabled) => onToggle(schedule, enabled)}
            onRunNow={() => onRunNow(schedule)}
            onEdit={() => onEdit(schedule)}
            clearNotes={clearNotesStateOf(lastTaskOf(tasks, schedule))}
            onClearNotes={() => onClearNotes(schedule)}
            onDelete={() => onDelete(schedule)}
          />
        ))
      )}
      <DeletedScheduleRuns runs={deletedScheduleRunsOf(entries, schedules, listState)} now={now} />
    </Flex>
  );
}
