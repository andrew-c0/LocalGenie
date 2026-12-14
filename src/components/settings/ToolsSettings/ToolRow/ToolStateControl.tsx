import { useToolStore } from "../../../../stores/toolStore";
import type { ToolSpec } from "../../../../types";
import type { ToolState } from "../../../../utils/toolAccess";
import {
  TOOL_STATE_LABEL,
  TOOL_STATE_SHORT_LABEL,
  toolStateChoices,
} from "../../../../utils/toolAccess";
import { scopeStateOf, TOOL_SCOPE_LABEL, type ToolScope } from "../../../../utils/toolScope";
import {
  SegmentedControl,
  type SegmentedOption,
} from "../../../ui/SegmentedControl/SegmentedControl";

interface ToolStateControlProps {
  tool: ToolSpec;
  /** The tool's name as its row shows it, for example "Read file". */
  label: string;
  /** Which conversations the control sets: chats or Dispatch. */
  scope: ToolScope;
  /** A locked tool, or a Dispatch-only tool in chats, cannot be set; its row says why. */
  disabled: boolean;
}

/** The Off / Ask / On choice of one tool for the scope the page shows. */
export function ToolStateControl({ tool, label, scope, disabled }: ToolStateControlProps) {
  const states = useToolStore((s) => s.states);
  const dispatchStates = useToolStore((s) => s.dispatchStates);
  const setState = useToolStore((s) => s.setState);
  const setDispatchState = useToolStore((s) => s.setDispatchState);
  const value = scopeStateOf(scope, tool.name, states, dispatchStates);
  const options: SegmentedOption<ToolState>[] = toolStateChoices(tool.name).map((choice) => ({
    value: choice,
    label: TOOL_STATE_SHORT_LABEL[choice],
    title: TOOL_STATE_LABEL[choice],
  }));

  const handleChange = (next: ToolState) => {
    if (scope === "chat") {
      void setState(tool.name, next);
    } else {
      void setDispatchState(tool.name, next);
    }
  };

  return (
    <SegmentedControl
      options={options}
      value={value}
      onChange={handleChange}
      aria-label={`${TOOL_SCOPE_LABEL[scope]} access to ${label}`}
      disabled={disabled}
    />
  );
}
