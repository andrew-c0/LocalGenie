import { Button, MessageBar, MessageBarBody } from "@fluentui/react-components";
import { AddRegular, ArrowLeftRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ScheduleDialog } from "../../components/dispatch/ScheduleDialog/ScheduleDialog";
import { ScheduleList } from "../../components/dispatch/ScheduleList/ScheduleList";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../components/ui/Flex/Flex";
import { LocalLoadStatus } from "../../components/ui/LocalLoadStatus/LocalLoadStatus";
import { PageHeader } from "../../components/ui/PageHeader/PageHeader";
import { Meta } from "../../components/ui/Typography/Typography";
import { runScheduleNow } from "../../services/dispatchScheduler";
import { storedVersionOf, useDispatchScheduleStore } from "../../stores/dispatchScheduleStore";
import type { DispatchSchedule } from "../../types";
import { scheduleToggleInput } from "../../utils/dispatchScheduleForm";
import { canAddSchedule, SCHEDULES_MAX_TOTAL } from "../../utils/dispatchScheduleLimits";
import { errorMessage } from "../../utils/errorMessage";
import { toast } from "../../utils/toast";
import "./DispatchSchedulesPage.css";

/** What the form is open for: a new schedule, or the one being edited. Null when it is closed. */
type ScheduleEditTarget = DispatchSchedule | "new";

/**
 * The Dispatch schedules: the notice about when they run, the list with its switches and actions, and the form to add or
 * edit one. A change is saved as soon as the switch moves. The list loads from this device, so a failed read is shown
 * with Try again.
 */
export default function DispatchSchedulesPage() {
  const navigate = useNavigate();
  const schedules = useDispatchScheduleStore((s) => s.schedules);
  const loaded = useDispatchScheduleStore((s) => s.loaded);
  const loadError = useDispatchScheduleStore((s) => s.loadError);
  const load = useDispatchScheduleStore((s) => s.load);
  const save = useDispatchScheduleStore((s) => s.save);
  const remove = useDispatchScheduleStore((s) => s.remove);
  const [editing, setEditing] = useState<ScheduleEditTarget | null>(null);
  const [deleting, setDeleting] = useState<DispatchSchedule | null>(null);
  const canAdd = loaded && canAddSchedule(schedules.length);

  const toggle = async (schedule: DispatchSchedule, enabled: boolean) => {
    try {
      await save(scheduleToggleInput(storedVersionOf(schedule), enabled, Date.now()));
    } catch (err) {
      toast.error(`Could not change ${schedule.name}`, errorMessage(err));
    }
  };

  const runNow = (schedule: DispatchSchedule) => {
    runScheduleNow(schedule.id).catch((err: unknown) => {
      toast.error(`Could not run ${schedule.name}`, errorMessage(err));
    });
  };

  const confirmDelete = async (schedule: DispatchSchedule) => {
    setDeleting(null);
    try {
      await remove(schedule.id);
    } catch (err) {
      toast.error(`Could not delete ${schedule.name}`, errorMessage(err));
    }
  };

  return (
    <div className="dispatch-schedules-page">
      <div className="dispatch-schedules-page__inner">
        <PageHeader
          title="Schedules"
          subtitle="Start a Dispatch conversation from a saved goal, on a timer"
          actions={
            <Flex gap="s" wrap>
              <Button
                appearance="secondary"
                icon={<ArrowLeftRegular />}
                onClick={() => navigate("/dispatch")}
              >
                Back to Dispatch
              </Button>
              <Button
                appearance="primary"
                icon={<AddRegular />}
                disabled={!canAdd}
                onClick={() => setEditing("new")}
              >
                New schedule
              </Button>
            </Flex>
          }
        />

        <MessageBar intent="info">
          <MessageBarBody>
            Schedules run only while LocalGenie is open or in the tray. A run that comes due while
            the app is closed or the computer is asleep is skipped, not made up later.
          </MessageBarBody>
        </MessageBar>

        {loaded && !canAdd && (
          <Meta>
            LocalGenie keeps at most {SCHEDULES_MAX_TOTAL} schedules. Delete one before adding
            another.
          </Meta>
        )}

        {loaded ? (
          <ScheduleList
            schedules={schedules}
            onToggle={(schedule, enabled) => void toggle(schedule, enabled)}
            onRunNow={runNow}
            onEdit={(schedule) => setEditing(schedule)}
            onDelete={(schedule) => setDeleting(schedule)}
          />
        ) : (
          <LocalLoadStatus
            loaded={loaded}
            loadError={loadError}
            onRetry={() => void load()}
            loadingText="Loading schedules…"
            failedText="Could not load the schedules."
          />
        )}
      </div>

      {editing !== null && (
        <ScheduleDialog
          schedule={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete schedule"
          message={`Delete "${deleting.name}"? The conversations it started stay in Dispatch.`}
          confirmLabel="Delete"
          onConfirm={() => void confirmDelete(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
