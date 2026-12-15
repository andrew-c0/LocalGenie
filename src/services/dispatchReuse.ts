import { useDispatchMemoryStore } from "../stores/dispatchMemoryStore";
import { useDispatchStore } from "../stores/dispatchStore";
import { useToolStore } from "../stores/toolStore";
import type { AttachedSkill, DispatchTask } from "../types";
import { memorySnapshot } from "../utils/dispatchMemory";
import { cancelledOutcome } from "../utils/toolLoop";
import { allowedToolsNow } from "./dispatchCreate";
import { answerPendingCalls } from "./toolLoop";

/**
 * Readies a kept conversation for a scheduled run, so the run behaves like a fresh reply to it, with the schedule's
 * current skills, tools and memory. Its grants ("Allow for this conversation") are kept: the user wants them to outlast
 * a run. Its per-tool switches are cleared, so the run starts with the tools the schedule chose. Without `useHistory` the
 * report and the error are cleared too, and the model sees nothing before the run's divider. The notes are kept either
 * way: they carry over between runs. Calls the app stopped on get a cancelled result first, so no result of an earlier
 * run lands after the divider.
 *
 * The memory flag and snapshot follow the schedule on every run: memory is used when `memoryWanted` (the schedule's
 * switch) and the global switch are both on, and then the active entries are taken. Rejects when a save fails.
 */
export async function prepareReusedConversation(
  task: DispatchTask,
  skills: AttachedSkill[],
  useHistory: boolean,
  memoryWanted: boolean,
): Promise<void> {
  answerPendingCalls(task.sessionId, cancelledOutcome());
  const allowedTools = await allowedToolsNow([]);
  const memory = useDispatchMemoryStore.getState();
  const useMemory = memory.enabled && memoryWanted;
  const dispatch = useDispatchStore.getState();
  await dispatch.refreshSnapshot(task.id, {
    skills,
    allowedTools,
    memory: memorySnapshot(memory.memories, useMemory),
    useMemory,
  });
  // The per-tool switches go back to the defaults, as in a new conversation; the grants stay (see above).
  useToolStore.getState().clearChatSwitches(task.sessionId);
  if (!useHistory) await dispatch.update(task.id, { report: null, error: null });
}
