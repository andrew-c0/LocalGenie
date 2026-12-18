import { Spinner } from "@fluentui/react-components";
import { useNow } from "../../../hooks/useNow";
import type { RunningToolCall } from "../../../stores/toolJobStore";
import { formatElapsedPaddedClock } from "../../../utils/runningTool";
import { toolSettingsName } from "../../../utils/toolSettingsNames";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta, Secondary } from "../../ui/Typography/Typography";
import "./RunningToolRow.css";

interface RunningToolRowProps {
  call: RunningToolCall;
}

/**
 * The row of a tool call that is running, in its tool-run card: a spinner, the tool's name and a summary line, then
 * the call's phase with the time it has run. The time ticks each second.
 */
export function RunningToolRow({ call }: RunningToolRowProps) {
  const now = useNow(true);
  const name = toolSettingsName(call.toolName);
  const phase = call.phase ?? "Starting";

  return (
    <Flex gap="s" align="start" className="running-tool-row">
      <Spinner size="tiny" />
      <Flex direction="column" gap="xxs" grow className="running-tool-row__text">
        <Flex gap="s" align="baseline" className="running-tool-row__title">
          <BodyStrong className="running-tool-row__name">{name}</BodyStrong>
          {call.summary && (
            <Secondary className="running-tool-row__summary" title={call.summary}>
              {call.summary}
            </Secondary>
          )}
        </Flex>
        <Meta>{`${phase} · ${formatElapsedPaddedClock(now - call.startedAt)}`}</Meta>
      </Flex>
    </Flex>
  );
}
