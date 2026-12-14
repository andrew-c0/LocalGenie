import { Switch } from "@fluentui/react-components";
import { useToolStore } from "../../../../stores/toolStore";
import type { ToolSpec } from "../../../../types";
import { toolCardLock } from "../../../../utils/toolCardLock";
import { groupCanTurnOn, groupIsOn } from "../../../../utils/toolGroupSwitch";
import { TOOL_SCOPE_ON_PHRASE, type ToolScope } from "../../../../utils/toolScope";

interface ToolGroupSwitchProps {
  /** The group's storage key, from `categoryGroupKey` or `serverGroupKey`. */
  groupKey: string;
  /** The group's name as the switch's label reads it, for example "Web" or an MCP server's name. */
  title: string;
  tools: ToolSpec[];
  scope: ToolScope;
}

/**
 * The on / off switch in an accordion's header. It is on while any of the group's tools is not off in the scope.
 * Turning it off remembers each tool's state; turning it on restores them. It is disabled only when it is off and
 * no tool in the group could be turned on.
 */
export function ToolGroupSwitch({ groupKey, title, tools, scope }: ToolGroupSwitchProps) {
  const states = useToolStore((s) => s.states);
  const dispatchStates = useToolStore((s) => s.dispatchStates);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const searchSources = useToolStore((s) => s.searchSources);
  const setGroupOn = useToolStore((s) => s.setGroupOn);

  const isLocked = (tool: ToolSpec) =>
    toolCardLock(tool, enabledSearchSources, searchSources).locked;
  const checked = groupIsOn(tools, scope, states, dispatchStates);
  const canTurnOn = groupCanTurnOn(tools, scope, isLocked);

  return (
    <Switch
      aria-label={`Turn ${title} tools ${TOOL_SCOPE_ON_PHRASE[scope]}`}
      checked={checked}
      disabled={!checked && !canTurnOn}
      onChange={(_, data) => void setGroupOn(scope, groupKey, tools, data.checked)}
    />
  );
}
