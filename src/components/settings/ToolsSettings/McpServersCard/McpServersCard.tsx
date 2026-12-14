import { Button } from "@fluentui/react-components";
import { AddRegular, PlugConnectedRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useMcpStore } from "../../../../stores/mcpStore";
import type { McpServerConfig, McpServerInfo } from "../../../../types";
import { sortServersByName } from "../../../../utils/mcpServers";
import type { McpServerToolGroup } from "../../../../utils/mcpTools";
import type { ToolScope } from "../../../../utils/toolScope";
import { ConfirmDialog } from "../../../ui/ConfirmDialog/ConfirmDialog";
import { RetryBlock } from "../../../ui/RetryBlock/RetryBlock";
import { SettingsExpander } from "../../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { SkeletonRows } from "../../../ui/Skeletons/SkeletonRows";
import { McpServerDrawer } from "./McpServerDrawer/McpServerDrawer";
import { McpServerRow } from "./McpServerRow/McpServerRow";

/** The server form while it is open: `config` is the server being edited, or null for a new one. */
interface OpenForm {
  config: McpServerConfig | null;
}

interface McpServersCardProps {
  /** The tools of each running server. Empty until the built-in tool list has loaded. */
  toolGroups: McpServerToolGroup[];
  /** The conversations the page is set for: chats or Dispatch. */
  scope: ToolScope;
}

/**
 * Settings > Tools: the MCP servers the user added, one expander per server, each with its switch, its controls
 * and its tools as rows. A skeleton shows while the list loads, and a retry sits under the expander when the read
 * fails, so it is visible without opening it. Removing a server asks first.
 */
export function McpServersCard({ toolGroups, scope }: McpServersCardProps) {
  const loaded = useMcpStore((s) => s.loaded);
  const loadError = useMcpStore((s) => s.loadError);
  const servers = useMcpStore((s) => s.servers);
  const load = useMcpStore((s) => s.load);
  const remove = useMcpStore((s) => s.remove);
  const [form, setForm] = useState<OpenForm | null>(null);
  const [removing, setRemoving] = useState<McpServerInfo | null>(null);
  const list = sortServersByName(Object.values(servers));
  const failed = !loaded && loadError !== null;
  const toolsByServer = new Map(toolGroups.map((group) => [group.serverId, group.tools]));

  const confirmRemove = () => {
    if (!removing) return;
    const id = removing.config.id;
    setRemoving(null);
    void remove(id);
  };

  return (
    <>
      <SettingsExpander
        title="MCP servers"
        icon={<PlugConnectedRegular />}
        description="Tools from servers you add. Turn a tool on only if you trust its server."
        control={
          <Button
            appearance="secondary"
            icon={<AddRegular />}
            disabled={!loaded}
            onClick={() => setForm({ config: null })}
          >
            Add server
          </Button>
        }
      >
        {!loaded && !failed && <SkeletonRows count={2} />}
        {loaded && list.length === 0 && <SettingsRowCard title="No MCP servers yet." />}
        {loaded &&
          list.map((info) => (
            <McpServerRow
              key={info.config.id}
              info={info}
              tools={toolsByServer.get(info.config.id) ?? []}
              scope={scope}
              onEdit={() => setForm({ config: info.config })}
              onRemove={() => setRemoving(info)}
            />
          ))}
      </SettingsExpander>

      {failed && (
        <RetryBlock
          compact
          error={loadError}
          subject="LocalGenie MCP servers"
          lead="Could not load the MCP servers."
          onRetry={() => void load()}
        />
      )}
      {form && <McpServerDrawer config={form.config} onClose={() => setForm(null)} />}
      {removing && (
        <ConfirmDialog
          title="Remove this MCP server?"
          message={`${removing.config.name} is removed and its tools leave the tool list. Its command or address and the values you typed are deleted too.`}
          confirmLabel="Remove"
          onConfirm={confirmRemove}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}
