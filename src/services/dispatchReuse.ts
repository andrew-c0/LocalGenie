import { useDispatchStore } from "../stores/dispatchStore";
import { useToolStore } from "../stores/toolStore";
import type { AttachedSkill, DispatchTask } from "../types";
import { cancelledOutcome } from "../utils/toolLoop";
import { allowedToolsNow } from "./dispatchCreate";
import { answerPendingCalls } from "./toolLoop";

/**
 * Readies a kept conversation for a scheduled run, so the run behaves like a fresh reply to it, with the schedule's
 * current skills and tools. Its approvals for this conversation ("Allow for this conversation") and its switches
 * are cleared, so an unattended run never inherits an earlier approval. Without `useHistory` the notes, the report
 * and the error are cleared too, and the model sees nothing before the run's divider. Calls the app stopped on get a
 * cancelled result first, so no result of an earlier run lands after the divider. Rejects when a save fails.
 */
export async function prepareReusedConversation(
  task: DispatchTask,
  skills: AttachedSkill[],
  useHistory: boolean,
): Promise<void> {
  answerPendingCalls(task.sessionId, cancelledOutcome());
  const allowedTools = await allowedToolsNow([]);
  const dispatch = useDispatchStore.getState();
  await dispatch.refreshSnapshot(task.id, { skills, allowedTools });
  // A new conversation starts with no grants and no switches, so the reused one does too.
  useToolStore.getState().clearChatToolSettings(task.sessionId);
  if (!useHistory) await dispatch.update(task.id, { notes: "", report: null, error: null });
}
