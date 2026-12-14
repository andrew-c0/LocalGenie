import { Button, Spinner } from "@fluentui/react-components";
import { DatePicker } from "@fluentui/react-datepicker-compat";
import {
  CalendarLtrRegular,
  DeleteRegular,
  DocumentBulletListRegular,
  StopRegular,
} from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { useState } from "react";
import { useAsyncData } from "../../../hooks/useAsyncData";
import { useLocalToday } from "../../../hooks/useLocalToday";
import { useRunningWork } from "../../../hooks/useRunningWork";
import * as geniex from "../../../services/geniex";
import { useModelStore } from "../../../stores/modelStore";
import type { ServerLogLine } from "../../../types";
import { errorMessage } from "../../../utils/errorMessage";
import { countLabel } from "../../../utils/format";
import {
  dayStart,
  formatLogDay,
  LOG_HISTORY_DAYS,
  localDayKey,
  selectableDays,
  shownDay,
  unselectableDaysInRange,
} from "../../../utils/serverLogHistory";
import { emptyLogsMessage, isExternalServer } from "../../../utils/serverLogs";
import { stopServerBlockedReason } from "../../../utils/serverStop";
import { toast } from "../../../utils/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../ui/Flex/Flex";
import { LockedTooltip } from "../../ui/LockedTooltip/LockedTooltip";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { SettingsSection } from "../../ui/SettingsSection/SettingsSection";
import { SkeletonLines } from "../../ui/Skeletons/SkeletonLines";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import ServerLogLines from "./ServerLogLines/ServerLogLines";
import { useForceStopServer } from "./useForceStopServer";
import { useLiveServerLogs } from "./useLiveServerLogs";
import "./ServerLogsCard.css";

/** What the log view shows: the live buffer for today, or the stored lines of a past day. */
interface LogView {
  status: "loading" | "ready" | "error";
  lines: readonly ServerLogLine[];
  error: unknown;
  retry: () => void;
}

/**
 * Server output, in the Settings style: a day picker (today is the live view; the last 7 stored days are read only), the
 * line count with Stop server and Clear, and the log. Clear deletes the live view and every stored day.
 */
export default function ServerLogsCard() {
  const today = useLocalToday();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [confirmingStop, setConfirmingStop] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const live = useLiveServerLogs();
  const days = useAsyncData(`server-log-days:${today}`, () => geniex.listServerLogDays());
  const selectable = selectableDays(days.data ?? [], today);
  const shown = shownDay(selectedDay, today, selectable);
  const isLive = shown === today;
  const stored = useAsyncData(isLive ? null : shown, (day) => geniex.getServerLogDay(day));

  const running = useModelStore((s) => s.serverStatus.running);
  const serverOptions = useModelStore((s) => s.serverOptions);
  const external = isExternalServer(running, serverOptions);
  const port = useModelStore((s) => s.serverPort);
  const { stopping, forceStop } = useForceStopServer();
  const blockedReason = stopServerBlockedReason(useRunningWork());
  // The tooltip explains a lock only while the server could otherwise be stopped.
  const stopLockReason = running && !stopping ? blockedReason : null;
  const stopDisabled = !running || stopping || blockedReason !== null;

  const view: LogView = isLive
    ? { status: live.status, lines: live.lines, error: live.error, retry: live.retry }
    : {
        status: stored.status,
        lines: stored.data ?? [],
        error: stored.error,
        retry: stored.retry,
      };
  // Clear deletes the live view and every stored day, so it is enabled while either one has lines.
  const hasStoredDays = (days.data ?? []).length > 0;
  const canClear = live.lines.length > 0 || hasStoredDays;
  const logCaption = isLive ? "newest at the bottom" : "read only";
  const countText =
    view.status === "ready"
      ? `${countLabel(view.lines.length, "line", "lines")} · ${logCaption}`
      : logCaption;
  const oldestDay = selectable[selectable.length - 1] ?? today;

  const pickDay = (date: Date | null | undefined) => {
    if (!date) return;
    const key = localDayKey(date);
    setSelectedDay(key === today ? null : key);
  };

  const clearAll = async () => {
    try {
      await live.clear();
      setSelectedDay(null);
      days.retry();
    } catch (err) {
      toast.error("Could not clear the server logs", errorMessage(err));
    }
  };

  const confirmStop = () => {
    setConfirmingStop(false);
    void forceStop();
  };

  const confirmClear = () => {
    setConfirmingClear(false);
    void clearAll();
  };

  const logBody = (): ReactNode => {
    if (view.status === "loading") {
      return (
        <div className="server-logs__panel">
          <SkeletonLines lines={6} />
        </div>
      );
    }
    if (view.status === "error") {
      return (
        <div className="server-logs__panel">
          <RetryBlock error={view.error} subject="The server log" onRetry={view.retry} />
        </div>
      );
    }
    if (view.lines.length === 0) {
      return (
        <div className="server-logs__panel">
          <StateBlock
            icon={<DocumentBulletListRegular />}
            message={isLive ? emptyLogsMessage(external) : "No lines were stored for this day."}
          />
        </div>
      );
    }
    return (
      <ServerLogLines
        lines={view.lines}
        label={isLive ? "Server output, today" : `Stored server output, ${shown}`}
      />
    );
  };

  return (
    <>
      <SettingsSection>
        <SettingsRowCard
          title="Day"
          icon={<CalendarLtrRegular />}
          description="Today shows the live output. Past days show the output stored that day, read only."
        >
          <DatePicker
            aria-label="Day of the server output"
            value={dayStart(shown) ?? null}
            minDate={dayStart(oldestDay) ?? undefined}
            maxDate={dayStart(today) ?? undefined}
            calendar={{ restrictedDates: unselectableDaysInRange(selectable, today) }}
            disabled={days.status === "loading"}
            formatDate={(date) => (date ? formatLogDay(localDayKey(date), today) : "")}
            onSelectDate={pickDay}
          />
        </SettingsRowCard>
        {days.status === "error" && (
          <RetryBlock
            compact
            error={days.error}
            subject="The server log"
            lead={`The days with output could not be listed (the last ${LOG_HISTORY_DAYS} days).`}
            onRetry={days.retry}
          />
        )}
        <SettingsRowCard title="Server output" description={countText}>
          <Flex gap="s" align="center">
            <LockedTooltip reason={stopLockReason}>
              <Button
                appearance="secondary"
                icon={stopping ? <Spinner size="tiny" /> : <StopRegular />}
                onClick={() => setConfirmingStop(true)}
                disabled={stopDisabled}
              >
                {stopping ? "Stopping…" : "Stop server"}
              </Button>
            </LockedTooltip>
            <Button
              appearance="secondary"
              icon={<DeleteRegular />}
              onClick={() => setConfirmingClear(true)}
              disabled={!canClear}
            >
              Clear
            </Button>
          </Flex>
        </SettingsRowCard>
        {logBody()}
      </SettingsSection>

      {confirmingStop && (
        <ConfirmDialog
          title="Stop the GenieX server?"
          message={`This stops the server on port ${port}, including one started outside this app session. Any loaded model is unloaded, and a running chat or Dispatch reply is cut off. Load a model to start it again: LocalGenie then starts its own server, and its logs show here.`}
          confirmLabel="Stop server"
          onConfirm={confirmStop}
          onCancel={() => setConfirmingStop(false)}
        />
      )}
      {confirmingClear && (
        <ConfirmDialog
          title="Clear all server logs?"
          message={`This deletes the live output and the stored server logs of all ${LOG_HISTORY_DAYS} days. It cannot be undone.`}
          confirmLabel="Clear logs"
          onConfirm={confirmClear}
          onCancel={() => setConfirmingClear(false)}
        />
      )}
    </>
  );
}
