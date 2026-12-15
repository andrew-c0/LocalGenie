import { useConversationGrants } from "../../../hooks/useConversationGrants";
import { useToolStore } from "../../../stores/toolStore";
import {
  conversationToolsLabel,
  effectiveDispatchStates,
  riskWarningText,
} from "../../../utils/dispatchTools";
import { countInUse } from "../../../utils/pickList";
import { toolPickItems } from "../../../utils/toolPickItems";
import { toolEntriesOf } from "../../../utils/toolsChip";
import { ToolGrantList } from "../../ChatInput/ToolsChip/ToolGrantList/ToolGrantList";
import {
  type ToolSwitches,
  ToolsChipPanel,
} from "../../ChatInput/ToolsChip/ToolsChipPanel/ToolsChipPanel";

interface DispatchToolsChipProps {
  /** The conversation's tool switches. */
  switches: ToolSwitches;
}

/**
 * The tools chip under a Dispatch conversation's field. It lists every tool with its Dispatch state; an Off tool is
 * unavailable, and the ones On or Request approval are used when switched on here. A read tool with a network tool,
 * or a write tool, shows the risk warning. Renders nothing when there are no tools.
 */
export function DispatchToolsChip({ switches }: DispatchToolsChipProps) {
  const tools = useToolStore((s) => s.tools);
  const dispatchStates = useToolStore((s) => s.dispatchStates);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const searchSources = useToolStore((s) => s.searchSources);
  const { grants, revoke } = useConversationGrants(switches.sessionId);

  if (tools.length === 0) return null;

  const states = effectiveDispatchStates(
    tools.map((spec) => spec.name),
    dispatchStates,
  );
  const entries = toolEntriesOf(tools, {
    isDispatch: true,
    states,
    enabledSearchSources,
    searchSources,
    disabled: switches.disabled,
  });
  const items = toolPickItems(entries);
  const offered = entries.filter((entry) => entry.checked).map((entry) => entry.tool.name);

  return (
    <ToolsChipPanel
      items={items}
      label={conversationToolsLabel(countInUse(items))}
      heading="Tools for this conversation"
      warning={riskWarningText(tools, offered)}
      details={<ToolGrantList grants={grants} tools={tools} inDispatch onRevoke={revoke} />}
      onToggle={switches.onToggle}
    />
  );
}
