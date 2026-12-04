import { useToolStore } from "../../../stores/toolStore";
import { chatToolRows, chatToolsLabel } from "../../../utils/chatTools";
import { checkedCount, toolEntriesOf } from "../../../utils/toolsChip";
import { ToolsChipPanel } from "./ToolsChipPanel/ToolsChipPanel";

interface ChatToolsChipProps {
  /** The chat's session: its per-chat switches are the session's entries in the tool store. */
  sessionId: string;
}

/**
 * The composer's tools chip for a chat. It lists the tools that are not Off in the chat states, and switches
 * them for this chat only. Renders nothing when there are no such tools.
 */
export function ChatToolsChip({ sessionId }: ChatToolsChipProps) {
  const tools = useToolStore((s) => s.tools);
  const states = useToolStore((s) => s.states);
  const chatDisabled = useToolStore((s) => s.chatDisabled);
  const setChatToolEnabled = useToolStore((s) => s.setChatToolEnabled);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const searchSources = useToolStore((s) => s.searchSources);

  const rows = chatToolRows(tools, states);
  if (rows.length === 0) return null;

  const entries = toolEntriesOf(rows, {
    isDispatch: false,
    states,
    enabledSearchSources,
    searchSources,
    disabled: chatDisabled[sessionId] ?? [],
  });

  return (
    <ToolsChipPanel
      entries={entries}
      label={chatToolsLabel(checkedCount(entries))}
      heading="Tools for this chat"
      warning={null}
      switchLabel="Use in this chat"
      onToggle={(name, enabled) => setChatToolEnabled(sessionId, name, enabled)}
    />
  );
}
