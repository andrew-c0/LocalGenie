import { Switch } from "@fluentui/react-components";
import { useMcpStore } from "../../../../../stores/mcpStore";
import type { McpServerInfo, ToolSpec } from "../../../../../types";
import { statusLabel, toolCountLabel, transportLabel } from "../../../../../utils/mcpServers";
import { serverGroupKey } from "../../../../../utils/toolGroupSwitch";
import type { ToolScope } from "../../../../../utils/toolScope";
import { SettingsExpander } from "../../../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../../../ui/SettingsRowCard/SettingsRowCard";
import { ToolGroupSwitch } from "../../ToolGroupSwitch/ToolGroupSwitch";
import { ToolRow } from "../../ToolRow/ToolRow";
import { McpErrorText } from "../McpErrorText/McpErrorText";
import { McpServerActions } from "./McpServerActions";

interface McpServerRowProps {
  info: McpServerInfo;
  /** The server's tools, shown as rows under it. Empty while it is not running. */
  tools: ToolSpec[];
  /** The conversations the page is set for: chats or Dispatch. */
  scope: ToolScope;
  onEdit: () => void;
  onRemove: () => void;
}

/**
 * One MCP server as an expander: its name, transport and tool count, with its status and, when it has tools, the
 * group switch at the end of the header. Opened, it holds the connect-at-start switch, the server's buttons, the
 * reason it failed, and its tools.
 */
export function McpServerRow({ info, tools, scope, onEdit, onRemove }: McpServerRowProps) {
  const { config, status, error, toolCount } = info;
  const busy = useMcpStore((s) => s.busyIds.includes(config.id));
  const setEnabled = useMcpStore((s) => s.setEnabled);

  return (
    <SettingsExpander
      title={config.name}
      description={`${transportLabel(config.transport)} · ${toolCountLabel(toolCount)}`}
      value={statusLabel(status)}
      control={
        tools.length > 0 ? (
          <ToolGroupSwitch
            groupKey={serverGroupKey(config.id)}
            title={config.name}
            tools={tools}
            scope={scope}
          />
        ) : undefined
      }
    >
      <SettingsRowCard
        title="Connect when LocalGenie starts"
        help="Applies at the next launch. Switching it does not start or stop the server now."
      >
        <Switch
          aria-label={`Connect ${config.name} when LocalGenie starts`}
          checked={config.enabled}
          disabled={busy}
          onChange={(_, data) => void setEnabled(config.id, data.checked)}
        />
      </SettingsRowCard>

      {status === "failed" && error && (
        <SettingsRowCard title="Why it failed" block>
          <McpErrorText text={error} />
        </SettingsRowCard>
      )}

      <SettingsRowCard
        title="Server"
        help="Start or stop it now, read its tools again, change it or remove it."
      >
        <McpServerActions info={info} onEdit={onEdit} onRemove={onRemove} />
      </SettingsRowCard>

      {tools.length === 0 ? (
        <SettingsRowCard title="No tools yet" description="Its tools appear here while it runs." />
      ) : (
        tools.map((tool) => <ToolRow key={tool.name} tool={tool} scope={scope} />)
      )}
    </SettingsExpander>
  );
}
