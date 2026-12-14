import { Button, Tooltip } from "@fluentui/react-components";
import { ArrowClockwiseRegular } from "@fluentui/react-icons";
import { useMcpStore } from "../../../../../stores/mcpStore";
import type { McpServerInfo } from "../../../../../types";
import { canRefresh, canStop } from "../../../../../utils/mcpServers";
import { Flex } from "../../../../ui/Flex/Flex";

interface McpServerActionsProps {
  info: McpServerInfo;
  onEdit: () => void;
  onRemove: () => void;
}

/**
 * The buttons of one MCP server: Start or Stop, Refresh (running only), Edit and Remove. They wait while a change
 * to the server is in progress. Remove only asks for the removal; the confirmation is the caller's.
 */
export function McpServerActions({ info, onEdit, onRemove }: McpServerActionsProps) {
  const { config } = info;
  const busy = useMcpStore((s) => s.busyIds.includes(config.id));
  const start = useMcpStore((s) => s.start);
  const stop = useMcpStore((s) => s.stop);
  const refresh = useMcpStore((s) => s.refresh);

  return (
    <Flex gap="s" wrap justify="end">
      {canStop(info) ? (
        <Button appearance="secondary" disabled={busy} onClick={() => void stop(config.id)}>
          Stop
        </Button>
      ) : (
        <Button appearance="secondary" disabled={busy} onClick={() => void start(config.id)}>
          Start
        </Button>
      )}
      {canRefresh(info) && (
        <Tooltip content="Read the server's tools again" relationship="label">
          <Button
            appearance="secondary"
            icon={<ArrowClockwiseRegular />}
            disabled={busy}
            onClick={() => void refresh(config.id)}
          >
            Refresh
          </Button>
        </Tooltip>
      )}
      <Button appearance="secondary" disabled={busy} onClick={onEdit}>
        Edit
      </Button>
      <Button appearance="secondary" disabled={busy} onClick={onRemove}>
        Remove
      </Button>
    </Flex>
  );
}
