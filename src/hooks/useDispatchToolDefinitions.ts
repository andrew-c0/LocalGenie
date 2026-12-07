import { useToolStore } from "../stores/toolStore";
import type { ToolDefinition } from "../types";
import { REMEMBER_TOOL } from "../utils/dispatchMemory";
import { effectiveDispatchStates, NOTES_TOOL } from "../utils/dispatchTools";
import { offeredTools } from "../utils/toolLoop";

/**
 * The tool definitions a Dispatch conversation offers, read from the tool store the way its turn reads them: the
 * registry tools whose Dispatch state is On or Request approval, without the ones in `switchedOff`, plus the notes
 * tool every conversation has, and the remember tool when `rememberOn` (the conversation uses memory). Pass nothing
 * for the tools the Settings line counts.
 */
export function useDispatchToolDefinitions(
  switchedOff: readonly string[] = [],
  rememberOn = false,
): ToolDefinition[] {
  const tools = useToolStore((s) => s.tools);
  const dispatchStates = useToolStore((s) => s.dispatchStates);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const searchSources = useToolStore((s) => s.searchSources);
  const allowedFolders = useToolStore((s) => s.allowedFolders);

  const states = effectiveDispatchStates(
    tools.map((spec) => spec.name),
    dispatchStates,
  );
  const offered = offeredTools(
    tools.filter((spec) => !switchedOff.includes(spec.name)),
    states,
    enabledSearchSources,
    searchSources,
    allowedFolders,
  );
  return [...offered, NOTES_TOOL, ...(rememberOn ? [REMEMBER_TOOL] : [])];
}
