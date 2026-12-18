import { useDispatchScheduleStore } from "../stores/dispatchScheduleStore";
import { useDispatchSkillStore } from "../stores/dispatchSkillStore";
import { useDispatchStore } from "../stores/dispatchStore";
import { useModelStore } from "../stores/modelStore";
import type {
  AttachedSkill,
  DispatchSchedule,
  DispatchScheduleRun,
  DispatchSkill,
  DispatchTask,
} from "../types";
import {
  nextRunAfter,
  parseRecurrence,
  type Recurrence,
  RUN_GRACE_MS,
  runDisposition,
} from "../utils/dispatchSchedule";
import { storedScheduleInput } from "../utils/dispatchScheduleForm";
import {
  failedRunOutcome,
  MISSED_OUTCOME,
  modelMissingOutcome,
  NO_MODEL_OUTCOME,
  PREVIOUS_WORKING_OUTCOME,
  skippedRunOutcome,
  startedOutcome,
} from "../utils/dispatchScheduleOutcome";
import { pickedSkillsOf } from "../utils/dispatchSkills";
import { isBusy } from "../utils/dispatchTask";
import { errorMessage } from "../utils/errorMessage";
import { previousResultOf, runPromptOf } from "../utils/previousRun";
import { runDividerTypeOf, scheduledRunLine } from "../utils/scheduledRun";
import { toast } from "../utils/toast";
import { saveSystemLine } from "./chatEvents";
import { createDispatchConversation } from "./dispatchCreate";
import { prepareReusedConversation } from "./dispatchReuse";
import {
  isTurnRunning,
  newConversationBlockReason,
  recordModel,
  sendMessage,
} from "./dispatchRunner";

/**
 * The Dispatch scheduler. While the app runs (open or in the tray) it checks the schedules every 30 seconds and starts
 * the conversations that are due. A run that came due while the app was closed or the computer asleep is not made up
 * later: it is recorded as missed, and nothing is queued. A hidden window's timers may run about once a minute; the
 * grace window (5 minutes) allows for that.
 *
 * A run starts a conversation the way the new-conversation field does (`createDispatchConversation`, then the goal as
 * its first message). Without the earlier runs as context, the goal also carries the previous run's result, for
 * comparison (see `runPromptOf`). A tool set to Request approval waits for the user, as in any Dispatch conversation.
 */

/** How often the scheduler checks the schedules. */
const SCHEDULER_TICK_MS = 30 * 1000;

/** The schedules whose run is starting now, so one schedule never starts two runs at once. */
const startingIds = new Set<string>();

/**
 * The due time each schedule was last acted on this session. A run is not started twice for one due time, even when
 * its record could not be saved (the store keeps the old due time then).
 */
const handledDue = new Map<string, number>();

/** True while a check runs, so a slow check (a model load) is not overlapped by the next tick. */
let isChecking = false;

/** The outcome of starting a run: the conversation it started (or the previous one), and what happened. */
interface StartResult {
  taskId: string | null;
  outcome: string;
}

/** Starts the scheduler: one check now and then every 30 seconds. Returns the function that stops it. */
export function startDispatchScheduler(): () => void {
  void tick();
  const timer = window.setInterval(() => void tick(), SCHEDULER_TICK_MS);
  return () => window.clearInterval(timer);
}

async function tick(): Promise<void> {
  if (isChecking) return;
  isChecking = true;
  try {
    await runDueSchedules(Date.now());
  } catch (err) {
    console.warn("[dispatch] The schedule check failed:", err);
  } finally {
    isChecking = false;
  }
}

/** True once the lists the scheduler reads (conversations, skills, schedules) are loaded. Until then nothing runs. */
function schedulesReady(): boolean {
  return (
    useDispatchStore.getState().loaded &&
    useDispatchSkillStore.getState().loaded &&
    useDispatchScheduleStore.getState().loaded
  );
}

/**
 * Checks every enabled schedule once at `now`: a due run starts, a missed one is recorded, and a schedule with no due
 * time gets one. Exported for the tests; the scheduler calls it on each tick.
 */
export async function runDueSchedules(now: number): Promise<void> {
  if (!schedulesReady()) return;
  for (const schedule of useDispatchScheduleStore.getState().schedules) {
    if (schedule.enabled) await checkSchedule(schedule, now);
  }
}

async function checkSchedule(schedule: DispatchSchedule, now: number): Promise<void> {
  const recurrence = parseRecurrence(schedule.recurrence);
  if (recurrence === null) return;
  if (schedule.nextRunAt === null) {
    await saveNextRun(schedule, nextRunAfter(recurrence, new Date(now)));
    return;
  }
  if (startingIds.has(schedule.id) || handledDue.get(schedule.id) === schedule.nextRunAt) return;
  const disposition = runDisposition(schedule.nextRunAt, now, RUN_GRACE_MS);
  if (disposition === "not-due") return;

  handledDue.set(schedule.id, schedule.nextRunAt);
  if (disposition === "missed") {
    await saveRun(
      {
        id: schedule.id,
        // The last run stays as it was; a schedule that never ran shows its due time.
        lastRunAt: schedule.lastRunAt ?? schedule.nextRunAt,
        nextRunAt: nextRunAfter(recurrence, new Date(now)),
        lastTaskId: schedule.lastTaskId,
        outcome: MISSED_OUTCOME,
      },
      schedule.name,
    );
    return;
  }
  await runSchedule(schedule, recurrence, now);
}

/** Starts a due run and records it, with the next due time counted from when the start ends. */
async function runSchedule(
  schedule: DispatchSchedule,
  recurrence: Recurrence,
  now: number,
): Promise<void> {
  startingIds.add(schedule.id);
  try {
    const started = await startConversation(schedule);
    await saveRun(
      {
        id: schedule.id,
        lastRunAt: now,
        nextRunAt: nextRunAfter(recurrence, new Date(Date.now())),
        lastTaskId: started.taskId,
        outcome: started.outcome,
      },
      schedule.name,
    );
  } finally {
    startingIds.delete(schedule.id);
  }
}

/**
 * Starts a run now, whatever its due time: the same start path as a due run, recorded without moving the schedule's
 * next due time. Rejects when the schedules are still loading or the schedule is gone; a run that is skipped is
 * recorded as skipped and does not reject.
 */
export async function runScheduleNow(id: string): Promise<void> {
  if (!schedulesReady()) throw new Error("The schedules are still loading.");
  const schedule = useDispatchScheduleStore.getState().schedules.find((item) => item.id === id);
  if (!schedule) throw new Error("This schedule no longer exists.");
  if (startingIds.has(id)) return;
  startingIds.add(id);
  try {
    const started = await startConversation(schedule);
    await saveRun(
      {
        id,
        lastRunAt: Date.now(),
        nextRunAt: schedule.nextRunAt,
        lastTaskId: started.taskId,
        outcome: started.outcome,
      },
      schedule.name,
    );
  } finally {
    startingIds.delete(id);
  }
}

/**
 * Starts the conversation a schedule runs, or says why it does not. Nothing is queued when a run is skipped: the
 * outcome says so, and the next due time is set by the caller. Never rejects. The conversation of the previous run
 * (`lastTaskId`) is kept when this run starts none.
 */
async function startConversation(schedule: DispatchSchedule): Promise<StartResult> {
  const previousId = schedule.lastTaskId;
  const skipOutcome = skipReasonOf(schedule);
  if (skipOutcome !== null) return { taskId: previousId, outcome: skipOutcome };

  const skills = pickedSkillsOf(enabledSkills(), schedule.skillIds);
  const skillsLeftOut = schedule.skillIds.length - skills.length;
  const queued = isTurnRunning();
  // Read before the conversation is readied: a kept one loses its report when the run does not use the earlier runs.
  const previous = previousResultOf(earlierTaskOf(schedule.lastTaskId), schedule.useHistory);
  let task: DispatchTask;
  try {
    task = await conversationFor(schedule, skills);
  } catch (err) {
    return { taskId: previousId, outcome: failedRunOutcome(errorMessage(err)) };
  }
  try {
    await sendMessage(task.id, runPromptOf(schedule.goal, previous), []);
  } catch (err) {
    return { taskId: task.id, outcome: failedRunOutcome(errorMessage(err)) };
  }
  return { taskId: task.id, outcome: startedOutcome(queued, skillsLeftOut) };
}

/**
 * The conversation a run goes into. A schedule that does not keep one conversation always creates one. One that does
 * readies its last conversation when that still exists, and otherwise creates one. A kept conversation (new or reused)
 * gets the run's divider before the goal, and the model the run names (or the one loaded now) is recorded for it. A
 * conversation created for a run takes the notes of the last run's conversation, whatever its status.
 */
async function conversationFor(
  schedule: DispatchSchedule,
  skills: AttachedSkill[],
): Promise<DispatchTask> {
  if (!schedule.sameConversation) {
    const carried = earlierTaskOf(schedule.lastTaskId)?.notes ?? "";
    const created = await createDispatchConversation(
      schedule.goal,
      [],
      skills,
      schedule.id,
      schedule.useMemory,
    );
    const task = await carryNotes(created, carried);
    if (schedule.modelId !== null) recordModel(task.sessionId, schedule.modelId);
    return task;
  }
  const kept = earlierTaskOf(schedule.lastTaskId);
  const task =
    kept ??
    (await createDispatchConversation(schedule.goal, [], skills, schedule.id, schedule.useMemory));
  if (kept) await prepareReusedConversation(kept, skills, schedule.useHistory, schedule.useMemory);
  const modelId = schedule.modelId ?? useModelStore.getState().activeModelId;
  if (modelId !== null) recordModel(task.sessionId, modelId);
  saveSystemLine(
    task.sessionId,
    scheduledRunLine(runDividerTypeOf(schedule.useHistory), Date.now()),
    null,
  );
  return task;
}

/**
 * Gives a new conversation the notes its schedule carries from the last run, before the run's first request. Rejects
 * when the save fails, so the run fails with the reason; the previous conversation keeps its notes.
 */
async function carryNotes(task: DispatchTask, notes: string): Promise<DispatchTask> {
  if (notes === "") return task;
  return useDispatchStore.getState().update(task.id, { notes });
}

/**
 * The conversation the schedule's last run started, when it still exists. Undefined when the schedule has none or it
 * was deleted.
 */
function earlierTaskOf(lastTaskId: string | null): DispatchTask | undefined {
  if (lastTaskId === null) return undefined;
  return useDispatchStore.getState().tasks.find((task) => task.id === lastTaskId);
}

/** Why a run cannot start now, as the outcome to record, or null when it can start. */
function skipReasonOf(schedule: DispatchSchedule): string | null {
  if (previousIsBusy(schedule.lastTaskId)) return PREVIOUS_WORKING_OUTCOME;
  if (schedule.modelId === null) {
    if (useModelStore.getState().activeModelId === null) return NO_MODEL_OUTCOME;
  } else if (!isInstalled(schedule.modelId)) {
    return modelMissingOutcome(schedule.modelId);
  }
  const refusal = newConversationBlockReason(schedule.modelId !== null);
  return refusal === null ? null : skippedRunOutcome(refusal);
}

/** True when the conversation a schedule started last is still working or waiting. */
function previousIsBusy(taskId: string | null): boolean {
  if (taskId === null) return false;
  const task = useDispatchStore.getState().tasks.find((item) => item.id === taskId);
  return task !== undefined && isBusy(task.status);
}

function isInstalled(modelId: string): boolean {
  return useModelStore.getState().models.some((model) => model.name === modelId);
}

/** The skills that are on. A schedule's skill that is off or deleted is left out of the run. */
function enabledSkills(): DispatchSkill[] {
  return useDispatchSkillStore.getState().skills.filter((skill) => skill.enabled);
}

/**
 * Stores a schedule's next due time, for a schedule that has none. A failed save is logged; the check retries it on
 * the next tick, and nothing runs in the meantime.
 */
async function saveNextRun(schedule: DispatchSchedule, nextRunAt: number): Promise<void> {
  try {
    await useDispatchScheduleStore.getState().save(storedScheduleInput(schedule, nextRunAt));
  } catch (err) {
    console.warn("[dispatch] Could not set a schedule's next run:", err);
  }
}

/** Stores what a run did. A failed save is shown once: the run is not repeated, since its due time was handled. */
async function saveRun(run: DispatchScheduleRun, name: string): Promise<void> {
  try {
    await useDispatchScheduleStore.getState().recordRun(run);
  } catch (err) {
    console.warn("[dispatch] Could not record a schedule run:", err);
    toast.error(`Could not save the last run of ${name}`, errorMessage(err));
  }
}
