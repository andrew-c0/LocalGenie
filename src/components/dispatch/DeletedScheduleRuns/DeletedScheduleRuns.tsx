import { CalendarCancelRegular } from "@fluentui/react-icons";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { ScheduleRunList } from "../ScheduleRunList/ScheduleRunList";

interface DeletedScheduleRunsProps {
  /** The conversations whose schedule was deleted, newest first. */
  runs: ConversationEntry[];
  now: number;
}

/**
 * The runs of deleted schedules, as a last accordion. Shown only when there are any. Their conversations stay in
 * Dispatch and open as usual; nothing updates them again.
 */
export function DeletedScheduleRuns({ runs, now }: DeletedScheduleRunsProps) {
  if (runs.length === 0) return null;
  return (
    <SettingsExpander
      title={`Runs of deleted schedules (${runs.length})`}
      icon={<CalendarCancelRegular />}
    >
      <ScheduleRunList runs={runs} now={now} />
    </SettingsExpander>
  );
}
