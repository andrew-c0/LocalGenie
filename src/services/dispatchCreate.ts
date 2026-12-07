import { useDispatchMemoryStore } from "../stores/dispatchMemoryStore";
import { useDispatchStore } from "../stores/dispatchStore";
import { useToolStore } from "../stores/toolStore";
import type { AttachedSkill, DispatchTask } from "../types";
import { memorySnapshot } from "../utils/dispatchMemory";
import { allowedToolNames, effectiveDispatchStates } from "../utils/dispatchTools";
import { ensureToolsLoaded } from "./toolLoop";

/**
 * The tools a conversation started now may use: the ones whose Dispatch state is On or Request approval, less the
 * `switchedOff` ones. The registry and its settings are loaded first. Used for a new conversation and for the refresh
 * of a kept one.
 */
export async function allowedToolsNow(switchedOff: readonly string[]): Promise<string[]> {
  // The recorded tools come from the registry, so its settings are loaded first.
  await ensureToolsLoaded();
  const tools = useToolStore.getState();
  return allowedToolNames(
    tools.tools,
    effectiveDispatchStates(
      tools.tools.map((spec) => spec.name),
      tools.dispatchStates,
    ),
    switchedOff,
  );
}

/**
 * Creates a Dispatch conversation for a goal, the way the new-conversation field and a schedule both do. Its recorded
 * tools are the ones the Dispatch tool states allow (On and Request approval) less those switched off, its skills are
 * a snapshot of the ones given, and the switched-off tools are written to its session. `scheduleId` is the schedule
 * that starts it, or null for a conversation started by hand. `memoryWanted` is the caller's choice (a schedule's
 * switch, or true for a conversation started by hand); the global memory switch still applies. The conversation's
 * memory is a snapshot of the active entries, taken now. Resolves with the conversation; rejects with the reason when
 * it cannot be created. The caller decides what to show.
 */
export async function createDispatchConversation(
  goal: string,
  switchedOff: readonly string[],
  skills: AttachedSkill[],
  scheduleId: string | null,
  memoryWanted: boolean,
): Promise<DispatchTask> {
  const allowed = await allowedToolsNow(switchedOff);
  const memory = useDispatchMemoryStore.getState();
  const useMemory = memoryWanted && memory.enabled;
  const task = await useDispatchStore.getState().create({
    goal,
    allowedTools: allowed,
    skills,
    scheduleId,
    memory: memorySnapshot(memory.memories, useMemory),
    useMemory,
  });
  const tools = useToolStore.getState();
  for (const name of switchedOff) tools.setChatToolEnabled(task.sessionId, name, false);
  return task;
}
