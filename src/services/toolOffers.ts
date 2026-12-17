import { useToolStore } from "../stores/toolStore";
import type { ToolDefinition } from "../types";
import { isDispatchOnlyTool } from "../utils/searchHistory";
import { offeredTools, toolCallsRefused } from "../utils/toolLoop";
import type { ModelRun } from "./chatRun";
import { loadModelCapabilities } from "./models";

// Which tools a request offers the model: the tool settings are loaded first, and a model that refuses tools gets none.

/** True once the warning for an unloaded tool store is logged. Cleared when the settings load. */
let warnedNotLoaded = false;

/**
 * Loads the tool settings if they are not loaded, before a request offers tools. When the load fails, the request
 * goes on without the registry tools: a warning is logged, once until the settings load. The caller then offers
 * what it has. Never rejects.
 */
export async function ensureToolsLoaded(): Promise<void> {
  await useToolStore.getState().ensureLoaded();
  if (useToolStore.getState().loaded) {
    warnedNotLoaded = false;
    return;
  }
  if (!warnedNotLoaded) {
    warnedNotLoaded = true;
    console.warn(
      "[tools] The tool settings are not loaded, so this request offers no registry tools.",
    );
  }
}

/**
 * The tool definitions a request offers: every tool whose state is not off and that is not switched
 * off for this chat. Undefined when none is on, or when the model's scan says it does not call tools.
 * An unknown or untested scan allows tools. When the settings are not loaded, none are offered.
 */
export async function toolsForRun(
  sessionId: string,
  run: ModelRun,
): Promise<ToolDefinition[] | undefined> {
  await ensureToolsLoaded();
  const store = useToolStore.getState();
  const { states, enabledSearchSources, searchSources, allowedFolders } = store;
  const chatTools = store.tools.filter(
    (spec) => !isDispatchOnlyTool(spec.name) && store.isToolEnabledInChat(sessionId, spec.name),
  );
  const offered = offeredTools(
    chatTools,
    states,
    enabledSearchSources,
    searchSources,
    allowedFolders,
  );
  if (offered.length === 0) return undefined;
  if (run.modelId && (await modelRefusesTools(run.modelId))) return undefined;
  return offered;
}

export async function modelRefusesTools(modelId: string): Promise<boolean> {
  const entries = await loadModelCapabilities(modelId).catch(() => []);
  return toolCallsRefused(entries);
}
