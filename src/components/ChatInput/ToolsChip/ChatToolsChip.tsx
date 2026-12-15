import { useConversationGrants } from "../../../hooks/useConversationGrants";
import { useToolStore } from "../../../stores/toolStore";
import { chatToolRows, chatToolsLabel } from "../../../utils/chatTools";
import { countInUse } from "../../../utils/pickList";
import { toolPickItems } from "../../../utils/toolPickItems";
import { toolEntriesOf } from "../../../utils/toolsChip";
import { ToolGrantList } from "./ToolGrantList/ToolGrantList";
import { type ToolSwitches, ToolsChipPanel } from "./ToolsChipPanel/ToolsChipPanel";

interface ChatToolsChipProps {
  /** The chat's tool switches: the open chat's, or the draft of a chat not started yet. */
  switches: ToolSwitches;
}

/**
 * The composer's tools chip for a chat. It lists every tool a chat can have (one that is Off in Settings is shown as
 * unavailable) and switches the others for this chat only. Renders nothing only when there are no tools.
 */
export function ChatToolsChip({ switches }: ChatToolsChipProps) {
  const tools = useToolStore((s) => s.tools);
  const states = useToolStore((s) => s.states);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const searchSources = useToolStore((s) => s.searchSources);
  const { grants, revoke } = useConversationGrants(switches.sessionId);

  const rows = chatToolRows(tools);
  if (rows.length === 0) return null;

  const entries = toolEntriesOf(rows, {
    isDispatch: false,
    states,
    enabledSearchSources,
    searchSources,
    disabled: switches.disabled,
  });
  const items = toolPickItems(entries);

  return (
    <ToolsChipPanel
      items={items}
      label={chatToolsLabel(countInUse(items))}
      heading="Tools for this chat"
      warning={null}
      details={<ToolGrantList grants={grants} tools={tools} inDispatch={false} onRevoke={revoke} />}
      onToggle={switches.onToggle}
    />
  );
}
