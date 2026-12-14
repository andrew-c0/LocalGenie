import { Button, Switch } from "@fluentui/react-components";
import {
  ClockRegular,
  DeleteRegular,
  EditRegular,
  EraserRegular,
  MoreHorizontalRegular,
  PlayRegular,
} from "@fluentui/react-icons";
import type { DispatchSchedule, DispatchSkill } from "../../../types";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { describeRecurrence, parseRecurrence } from "../../../utils/dispatchSchedule";
import { scheduleDetailRowsOf } from "../../../utils/scheduleDetails";
import type { ClearNotesState } from "../../../utils/scheduleNotes";
import { scheduleStateOf } from "../../../utils/scheduleRuns";
import { Flex } from "../../ui/Flex/Flex";
import { ItemRowMenu } from "../../ui/ItemRowMenu/ItemRowMenu";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { StatusIcon } from "../../ui/StatusIcon/StatusIcon";
import { ScheduleDetails } from "../ScheduleDetails/ScheduleDetails";
import { ScheduleRunList } from "../ScheduleRunList/ScheduleRunList";
import "./ScheduleItem.css";

interface ScheduleItemProps {
  schedule: DispatchSchedule;
  /** The conversations this schedule started, newest first. */
  runs: ConversationEntry[];
  skills: DispatchSkill[];
  now: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (enabled: boolean) => void;
  onRunNow: () => void;
  onEdit: () => void;
  /** Whether "Clear notes" can run, and why not. */
  clearNotes: ClearNotesState;
  onClearNotes: () => void;
  onDelete: () => void;
}

/**
 * One schedule as an accordion item. The header has its name, its status icon, its short repeat, the On/Off switch and a menu
 * (Run now, Edit, Clear notes, Delete). Expanded, it shows the details and the runs it started.
 */
export function ScheduleItem({
  schedule,
  runs,
  skills,
  now,
  open,
  onOpenChange,
  onToggle,
  onRunNow,
  onEdit,
  clearNotes,
  onClearNotes,
  onDelete,
}: ScheduleItemProps) {
  const state = scheduleStateOf(schedule, runs);
  const recurrence = parseRecurrence(schedule.recurrence);
  const repeats = recurrence ? describeRecurrence(recurrence) : "Repeat setting cannot be read";

  return (
    <SettingsExpander
      title={schedule.name}
      description={repeats}
      icon={<ClockRegular />}
      // The switch already says Off, so the icon does not repeat it.
      value={state.status === "off" ? undefined : <StatusIcon status={state.status} />}
      control={
        <Flex align="center" gap="s">
          <Switch
            aria-label={`Run ${schedule.name} on schedule`}
            label={schedule.enabled ? "On" : "Off"}
            checked={schedule.enabled}
            onChange={(_, data) => onToggle(data.checked)}
          />
          <ItemRowMenu
            name={schedule.name}
            items={[
              { label: "Run now", icon: <PlayRegular />, onClick: onRunNow },
              { label: "Edit", icon: <EditRegular />, onClick: onEdit },
              {
                label: "Clear notes",
                icon: <EraserRegular />,
                onClick: onClearNotes,
                disabled: !clearNotes.canClear,
                disabledReason: clearNotes.reason,
              },
              { label: "Delete", icon: <DeleteRegular />, onClick: onDelete },
            ]}
            trigger={
              <Button
                className="schedule-item__more"
                appearance="subtle"
                icon={<MoreHorizontalRegular />}
                aria-label={`More actions for ${schedule.name}`}
              />
            }
          />
        </Flex>
      }
      open={open}
      onOpenChange={onOpenChange}
    >
      <Flex direction="column" gap="m">
        <ScheduleDetails rows={scheduleDetailRowsOf(schedule, skills, now)} />
        <ScheduleRunList runs={runs} now={now} />
      </Flex>
    </SettingsExpander>
  );
}
