import { Button, Caption1, Card, Spinner, Text } from "@fluentui/react-components";
import {
  DeleteRegular,
  DocumentBulletListRegular,
  StopRegular,
  WarningRegular,
} from "@fluentui/react-icons";
import { useEffect, useRef, useState } from "react";
import { useTauriEvent } from "../../../hooks";
import { useRunningWork } from "../../../hooks/useRunningWork";
import * as geniex from "../../../services/geniex";
import { useModelStore } from "../../../stores/modelStore";
import type { ServerLogLine } from "../../../types";
import { emptyLogsMessage, isExternalServer } from "../../../utils/serverLogs";
import { stopServerBlockedReason } from "../../../utils/serverStop";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../ui/Flex/Flex";
import { LockedTooltip } from "../../ui/LockedTooltip/LockedTooltip";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { useForceStopServer } from "./useForceStopServer";
import "./ServerLogsCard.css";

/** Matches the backend buffer, so the view never holds more than the backend sends. */
const MAX_VISIBLE_LINES = 2000;

/** Live view of `geniex serve` output: starts from the backend backlog, then appends new lines. */
export default function ServerLogsCard() {
  const [lines, setLines] = useState<ServerLogLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const running = useModelStore((s) => s.serverStatus.running);
  const serverOptions = useModelStore((s) => s.serverOptions);
  const external = isExternalServer(running, serverOptions);
  const port = useModelStore((s) => s.serverPort);
  const [confirmingStop, setConfirmingStop] = useState(false);
  const { stopping, forceStop } = useForceStopServer();
  const blockedReason = stopServerBlockedReason(useRunningWork());
  // The tooltip explains a lock only while the server could otherwise be stopped.
  const stopLockReason = running && !stopping ? blockedReason : null;
  const stopDisabled = !running || stopping || blockedReason !== null;

  useEffect(() => {
    geniex
      .getServerLogs()
      .then(setLines)
      .catch((err) => setError(String(err)));
  }, []);

  // The backlog and live events can overlap, so a line is appended only once.
  useTauriEvent<ServerLogLine>("server-log", (line) => {
    setLines((prev) => {
      const last = prev[prev.length - 1];
      if (last && line.seq <= last.seq) return prev;
      return [...prev, line].slice(-MAX_VISIBLE_LINES);
    });
  });

  // Keep the newest line in view.
  useEffect(() => {
    const el = logRef.current;
    if (el && lines.length > 0) el.scrollTop = el.scrollHeight;
  }, [lines.length]);

  const handleClear = () => {
    geniex
      .clearServerLogs()
      .then(() => setLines([]))
      .catch((err) => setError(String(err)));
  };

  if (error) return <StateBlock icon={<WarningRegular />} message={error} />;

  const confirmStop = () => {
    setConfirmingStop(false);
    void forceStop();
  };

  return (
    <Card>
      <div className="server-logs-card__card">
        <div className="server-logs-card__toolbar">
          <Caption1>
            {lines.length} line{lines.length === 1 ? "" : "s"} · newest at the bottom
          </Caption1>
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
              onClick={handleClear}
              disabled={lines.length === 0}
            >
              Clear
            </Button>
          </Flex>
        </div>

        {lines.length === 0 ? (
          <StateBlock icon={<DocumentBulletListRegular />} message={emptyLogsMessage(external)} />
        ) : (
          <div className="server-logs-card__log" ref={logRef} role="log" aria-live="off">
            {lines.map((line) => (
              <Text
                key={line.seq}
                className={
                  line.stream === "stderr"
                    ? "server-logs-card__line server-logs-card__stderr"
                    : "server-logs-card__line"
                }
              >
                {line.message}
              </Text>
            ))}
          </div>
        )}
      </div>

      {confirmingStop && (
        <ConfirmDialog
          title="Stop the GenieX server?"
          message={`This stops the server on port ${port}, including one started outside this app session. Any loaded model is unloaded, and a running chat or Dispatch reply is cut off. Load a model to start it again: LocalGenie then starts its own server, and its logs show here.`}
          confirmLabel="Stop server"
          onConfirm={confirmStop}
          onCancel={() => setConfirmingStop(false)}
        />
      )}
    </Card>
  );
}
