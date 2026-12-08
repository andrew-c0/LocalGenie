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
 * current skills, tools and memory. Its approvals for this conversation ("Allow for this conversation") and its
 * switches are cleared, so an unattended run never inherits an earlier approval. Without `useHistory` the report and the
 * error are cleared too, and the model sees nothing before the run's divider. The notes are kept either way: they carry
 * over between runs. Calls the app stopped on
 * get a cancelled result first, so no result of an earlier run lands after the divider.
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
  // A new conversation starts with no grants and no switches, so the reused one does too.
  useToolStore.getState().clearChatToolSettings(task.sessionId);
  if (!useHistory) await dispatch.update(task.id, { report: null, error: null });
}
