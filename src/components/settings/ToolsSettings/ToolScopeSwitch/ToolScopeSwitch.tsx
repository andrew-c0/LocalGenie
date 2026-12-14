import { useToolScopeStore } from "../../../../stores/toolScopeStore";
import { TOOL_SCOPE_LABEL, type ToolScope } from "../../../../utils/toolScope";
import type { SegmentedOption } from "../../../ui/SegmentedControl/SegmentedControl";
import { SegmentedControl } from "../../../ui/SegmentedControl/SegmentedControl";

const SCOPE_OPTIONS: SegmentedOption<ToolScope>[] = [
  { value: "chat", label: TOOL_SCOPE_LABEL.chat },
  { value: "dispatch", label: TOOL_SCOPE_LABEL.dispatch },
];

/** The Chat / Dispatch switch of Settings > Tools, shown in the page header. It sets the scope the rows show. */
export function ToolScopeSwitch() {
  const scope = useToolScopeStore((s) => s.scope);
  const setScope = useToolScopeStore((s) => s.setScope);

  return (
    <SegmentedControl
      aria-label="Set the tools for"
      options={SCOPE_OPTIONS}
      value={scope}
      onChange={setScope}
    />
  );
}
