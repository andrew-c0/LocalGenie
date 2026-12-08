import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDispatchScheduleStore } from "../stores/dispatchScheduleStore";
import { useDispatchSkillStore } from "../stores/dispatchSkillStore";
import type {
  DispatchSchedule,
  DispatchScheduleInput,
  DispatchScheduleRun,
  DispatchSkill,
  DispatchTask,
  ModelInfo,
} from "../types";
import { serialiseRecurrence } from "../utils/dispatchSchedule";
import {
  MISSED_OUTCOME,
  modelMissingOutcome,
  NO_MODEL_OUTCOME,
  PREVIOUS_WORKING_OUTCOME,
} from "../utils/dispatchScheduleOutcome";
import { SCHEDULED_RUN_CONTINUES, SCHEDULED_RUN_FRESH } from "../utils/systemEvents";
import { runDueSchedules, runScheduleNow } from "./dispatchScheduler";

const createDispatchConversation = vi.fn();
vi.mock("./dispatchCreate", () => ({
  createDispatchConversation: (...args: unknown[]) => createDispatchConversation(...args),
}));

const sendMessage = vi.fn();
const recordModel = vi.fn();
const isTurnRunning = vi.fn();
const newConversationBlockReason = vi.fn();
vi.mock("./dispatchRunner", () => ({
  sendMessage: (...args: unknown[]) => sendMessage(...args),
  recordModel: (...args: unknown[]) => recordModel(...args),
  isTurnRunning: () => isTurnRunning(),
  newConversationBlockReason: (...args: unknown[]) => newConversationBlockReason(...args),
}));

const prepareReusedConversation = vi.fn();
vi.mock("./dispatchReuse", () => ({
  prepareReusedConversation: (...args: unknown[]) => prepareReusedConversation(...args),
}));

const saveSystemLine = vi.fn();
vi.mock("./chatEvents", () => ({
  saveSystemLine: (...args: unknown[]) => saveSystemLine(...args),
}));

const listDispatchSchedules = vi.fn();
const saveDispatchSchedule = vi.fn();
const deleteDispatchSchedule = vi.fn();
const recordDispatchScheduleRun = vi.fn();
vi.mock("./dispatchSchedules", () => ({
  listDispatchSchedules: () => listDispatchSchedules(),
  saveDispatchSchedule: (...args: unknown[]) => saveDispatchSchedule(...args),
  deleteDispatchSchedule: (...args: unknown[]) => deleteDispatchSchedule(...args),
  recordDispatchScheduleRun: (...args: unknown[]) => recordDispatchScheduleRun(...args),
}));

vi.mock("./dispatchSkills", () => ({
  listDispatchSkills: vi.fn(),
  saveDispatchSkill: vi.fn(),
  deleteDispatchSkill: vi.fn(),
}));

const toastError = vi.fn();
vi.mock("../utils/toast", () => ({
  toast: { error: (...args: unknown[]) => toastError(...args), success: vi.fn(), info: vi.fn() },
}));

/** The conversations the Dispatch store holds, for the busy check. */
const updateTask = vi.fn((_id: string, _patch: { notes?: string }) =>
  Promise.resolve({ ...task(), id: _id, notes: _patch.notes ?? "" }),
);
const dispatchState = {
  tasks: [] as DispatchTask[],
  loaded: true,
  update: (id: string, patch: { notes?: string }) => updateTask(id, patch),
};
vi.mock("../stores/dispatchStore", () => ({
  useDispatchStore: { getState: () => dispatchState },
}));

/** The models the model store holds, for the no-model and not-installed checks. */
const modelState = { activeModelId: "loaded-model" as string | null, models: [] as ModelInfo[] };
vi.mock("../stores/modelStore", () => ({
  useModelStore: { getState: () => modelState },
}));

/** 10 June 2026, 12:00 local time. The next 08:00 is 11 June. */
const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime();
const NEXT_0800 = new Date(2026, 5, 11, 8, 0, 0).getTime();
const DAILY_0800 = serialiseRecurrence({ kind: "daily", time: "08:00" });

let sequence = 0;

/** A schedule that is due a minute ago. Each one has its own id, since the scheduler remembers handled due times. */
function schedule(overrides: Partial<DispatchSchedule> = {}): DispatchSchedule {
  sequence += 1;
  return {
    id: `schedule-${sequence}`,
    name: "Morning",
    goal: "Summarise my notes",
    recurrence: DAILY_0800,
    skillIds: [],
    modelId: null,
    sameConversation: false,
    useHistory: false,
    useMemory: true,
    enabled: true,
    nextRunAt: NOW - 60_000,
    lastRunAt: null,
    lastTaskId: null,
    lastOutcome: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function task(overrides: Partial<DispatchTask> = {}): DispatchTask {
  return {
    id: "task-old",
    sessionId: "session-old",
    goal: "Old",
    scheduleId: null,
    status: "done",
    allowedTools: [],
    limits: { maxSteps: 10, maxMinutes: 10 },
    notes: "",
    report: null,
    error: null,
    steps: 0,
    skills: [],
    useMemory: true,
    memory: [],
    createdAt: 1,
    startedAt: null,
    finishedAt: null,
    ...overrides,
  };
}

function skill(id: string, enabled = true): DispatchSkill {
  return {
    id,
    name: `Skill ${id}`,
    description: "",
    body: `${id} steps`,
    enabled,
    createdAt: 1,
    updatedAt: 1,
  };
}

/** The schedule as the backend would return it after a run is recorded. */
function recordedSchedule(run: DispatchScheduleRun): DispatchSchedule {
  const current = useDispatchScheduleStore.getState().schedules.find((item) => item.id === run.id);
  if (!current) throw new Error(`no schedule ${run.id}`);
  return {
    ...current,
    lastRunAt: run.lastRunAt,
    nextRunAt: run.nextRunAt,
    lastTaskId: run.lastTaskId,
    lastOutcome: run.outcome,
  };
}

/** Puts the schedules into the store, as the bootstrap load does. */
function loadSchedules(list: DispatchSchedule[]) {
  useDispatchScheduleStore.setState({ schedules: list, loaded: true, loadError: null });
}

/** The run the scheduler recorded last. */
function lastRecordedRun(): DispatchScheduleRun {
  const calls = recordDispatchScheduleRun.mock.calls;
  const run: DispatchScheduleRun = calls[calls.length - 1][0];
  return run;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);

  dispatchState.tasks = [];
  dispatchState.loaded = true;
  modelState.activeModelId = "loaded-model";
  modelState.models = [];
  useDispatchSkillStore.setState({ skills: [], loaded: true, loadError: null });
  loadSchedules([]);

  isTurnRunning.mockReturnValue(false);
  newConversationBlockReason.mockReturnValue(null);
  createDispatchConversation.mockResolvedValue(task({ id: "task-new", sessionId: "session-new" }));
  prepareReusedConversation.mockResolvedValue(undefined);
  sendMessage.mockResolvedValue(undefined);
  recordDispatchScheduleRun.mockImplementation(async (run: DispatchScheduleRun) =>
    recordedSchedule(run),
  );
  saveDispatchSchedule.mockImplementation(async (input: DispatchScheduleInput) => ({
    ...schedule(),
    ...input,
    id: input.id ?? "created",
  }));
});

describe("a due run", () => {
  it("starts the goal as a conversation with the enabled skills and records it", async () => {
    useDispatchSkillStore.setState({ skills: [skill("a")] });
    const due = schedule({ skillIds: ["a"] });
    loadSchedules([due]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).toHaveBeenCalledWith(
      "Summarise my notes",
      [],
      [{ name: "Skill a", body: "a steps" }],
      due.id,
      true,
    );
    expect(sendMessage).toHaveBeenCalledWith("task-new", "Summarise my notes", []);
    expect(lastRecordedRun()).toEqual({
      id: due.id,
      lastRunAt: NOW,
      nextRunAt: NEXT_0800,
      lastTaskId: "task-new",
      outcome: "Started",
    });
  });

  it("records the schedule's model on the new conversation", async () => {
    modelState.models = [{ name: "other-model", size: "1 GB", source: "hf", precisions: [] }];
    loadSchedules([schedule({ modelId: "other-model" })]);

    await runDueSchedules(NOW);

    expect(recordModel).toHaveBeenCalledWith("session-new", "other-model");
    expect(newConversationBlockReason).toHaveBeenCalledWith(true);
  });

  it("leaves out skills that are off or deleted and says so", async () => {
    useDispatchSkillStore.setState({ skills: [skill("a"), skill("b", false)] });
    const due = schedule({ skillIds: ["a", "b", "gone"] });
    loadSchedules([due]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).toHaveBeenCalledWith(
      "Summarise my notes",
      [],
      [{ name: "Skill a", body: "a steps" }],
      due.id,
      true,
    );
    expect(lastRecordedRun().outcome).toBe("Started (2 skills were off or deleted)");
  });

  it("says the conversation waits behind another one when a turn is running", async () => {
    isTurnRunning.mockReturnValue(true);
    loadSchedules([schedule()]);

    await runDueSchedules(NOW);

    expect(sendMessage).toHaveBeenCalled();
    expect(lastRecordedRun().outcome).toBe("Started (waiting behind another conversation)");
  });

  it("records a failed start as its outcome, without sending the goal", async () => {
    createDispatchConversation.mockRejectedValue(new Error("database locked"));
    const due = schedule({ lastTaskId: "task-old" });
    loadSchedules([due]);

    await runDueSchedules(NOW);

    expect(sendMessage).not.toHaveBeenCalled();
    expect(lastRecordedRun()).toMatchObject({
      lastTaskId: "task-old",
      outcome: "Could not start: database locked",
    });
  });

  it("records the new conversation even when its goal could not be sent", async () => {
    sendMessage.mockRejectedValue(new Error("refused"));
    loadSchedules([schedule()]);

    await runDueSchedules(NOW);

    expect(lastRecordedRun()).toMatchObject({
      lastTaskId: "task-new",
      outcome: "Could not start: refused",
    });
  });
});

describe("missed and not-yet-due runs", () => {
  it("records a run due longer ago than the grace as missed, and starts nothing", async () => {
    const due = schedule({ nextRunAt: NOW - 10 * 60_000 });
    loadSchedules([due]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(lastRecordedRun()).toEqual({
      id: due.id,
      lastRunAt: due.nextRunAt,
      nextRunAt: NEXT_0800,
      lastTaskId: null,
      outcome: MISSED_OUTCOME,
    });
  });

  it("keeps the previous run time of a missed run", async () => {
    const previousRun = NOW - 24 * 60 * 60_000;
    loadSchedules([schedule({ nextRunAt: NOW - 10 * 60_000, lastRunAt: previousRun })]);

    await runDueSchedules(NOW);

    expect(lastRecordedRun().lastRunAt).toBe(previousRun);
  });

  it("does nothing before the due time", async () => {
    loadSchedules([schedule({ nextRunAt: NOW + 60_000 })]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(recordDispatchScheduleRun).not.toHaveBeenCalled();
  });

  it("does nothing for a disabled schedule, even when it is due", async () => {
    loadSchedules([schedule({ enabled: false })]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(recordDispatchScheduleRun).not.toHaveBeenCalled();
  });

  it("sets the due time of an enabled schedule that has none, without running it", async () => {
    const schedules = schedule({ nextRunAt: null });
    loadSchedules([schedules]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(saveDispatchSchedule).toHaveBeenCalledWith(
      expect.objectContaining({ id: schedules.id, nextRunAt: NEXT_0800 }),
    );
  });

  it("does nothing until the schedules, skills and conversations are loaded", async () => {
    loadSchedules([schedule()]);
    dispatchState.loaded = false;

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
  });
});

describe("skipped runs", () => {
  it("skips while the conversation the last run started is still working", async () => {
    dispatchState.tasks = [task({ id: "task-old", status: "running" })];
    loadSchedules([schedule({ lastTaskId: "task-old" })]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(lastRecordedRun()).toMatchObject({
      lastTaskId: "task-old",
      outcome: PREVIOUS_WORKING_OUTCOME,
      nextRunAt: NEXT_0800,
    });
  });

  it("skips while the previous conversation waits in the queue or for the user", async () => {
    dispatchState.tasks = [task({ id: "task-old", status: "queued" })];
    loadSchedules([schedule({ lastTaskId: "task-old" })]);

    await runDueSchedules(NOW);
    expect(createDispatchConversation).not.toHaveBeenCalled();

    dispatchState.tasks = [task({ id: "task-old", status: "needs_you" })];
    loadSchedules([schedule({ lastTaskId: "task-old" })]);
    await runDueSchedules(NOW);
    expect(createDispatchConversation).not.toHaveBeenCalled();
  });

  it("runs again when the previous conversation has finished", async () => {
    dispatchState.tasks = [task({ id: "task-old", status: "done" })];
    loadSchedules([schedule({ lastTaskId: "task-old" })]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).toHaveBeenCalledTimes(1);
  });

  it("skips when no model is loaded and the schedule names none", async () => {
    modelState.activeModelId = null;
    loadSchedules([schedule({ modelId: null })]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(lastRecordedRun().outcome).toBe(NO_MODEL_OUTCOME);
  });

  it("skips when the schedule's model is no longer installed", async () => {
    loadSchedules([schedule({ modelId: "removed-model" })]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(lastRecordedRun().outcome).toBe(modelMissingOutcome("removed-model"));
  });

  it("skips with the runner's reason when a chat reply holds the model", async () => {
    newConversationBlockReason.mockReturnValue("Wait for the chat reply to finish before sending.");
    loadSchedules([schedule()]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
    expect(lastRecordedRun().outcome).toBe(
      "Skipped: Wait for the chat reply to finish before sending.",
    );
  });
});

describe("no pile-up", () => {
  it("starts one run for a due time even when two checks overlap", async () => {
    let finish: (value: DispatchTask) => void = () => undefined;
    createDispatchConversation.mockImplementation(
      () =>
        new Promise<DispatchTask>((resolve) => {
          finish = resolve;
        }),
    );
    loadSchedules([schedule()]);

    const first = runDueSchedules(NOW);
    await runDueSchedules(NOW);
    finish(task({ id: "task-new", sessionId: "session-new" }));
    await first;

    expect(createDispatchConversation).toHaveBeenCalledTimes(1);
  });

  it("does not start a run again on the next check once it is recorded", async () => {
    loadSchedules([schedule()]);

    await runDueSchedules(NOW);
    await runDueSchedules(NOW + 30_000);

    expect(createDispatchConversation).toHaveBeenCalledTimes(1);
  });

  it("does not repeat a run whose record could not be saved, and shows the failure once", async () => {
    recordDispatchScheduleRun.mockRejectedValueOnce(new Error("disk full"));
    loadSchedules([schedule({ name: "Morning" })]);

    await runDueSchedules(NOW);
    await runDueSchedules(NOW + 30_000);
    await runDueSchedules(NOW + 60_000);

    expect(createDispatchConversation).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith("Could not save the last run of Morning", "disk full");
  });
});

describe("Run now", () => {
  it("starts a run before its due time and keeps the next due time", async () => {
    const later = NOW + 3 * 60 * 60_000;
    const scheduled = schedule({ nextRunAt: later });
    loadSchedules([scheduled]);

    await runScheduleNow(scheduled.id);

    expect(createDispatchConversation).toHaveBeenCalledTimes(1);
    expect(lastRecordedRun()).toEqual({
      id: scheduled.id,
      lastRunAt: NOW,
      nextRunAt: later,
      lastTaskId: "task-new",
      outcome: "Started",
    });
  });

  it("rejects while the schedules are still loading", async () => {
    const scheduled = schedule();
    loadSchedules([scheduled]);
    dispatchState.loaded = false;

    await expect(runScheduleNow(scheduled.id)).rejects.toThrow("still loading");
    expect(createDispatchConversation).not.toHaveBeenCalled();
  });

  it("rejects for a schedule that no longer exists", async () => {
    await expect(runScheduleNow("gone")).rejects.toThrow("no longer exists");
  });
});

describe("a run that keeps one conversation", () => {
  /** The conversation the schedule's last run started, as the store holds it. */
  const kept = task({
    id: "task-old",
    sessionId: "session-old",
    status: "done",
    scheduleId: "sched",
  });

  it("reuses the last conversation, readies it, and sends the goal to it", async () => {
    dispatchState.tasks = [kept];
    useDispatchSkillStore.setState({ skills: [skill("a")] });
    loadSchedules([
      schedule({
        id: "kept-1",
        sameConversation: true,
        useHistory: true,
        useMemory: true,
        skillIds: ["a"],
        lastTaskId: "task-old",
      }),
    ]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).not.toHaveBeenCalled();
    expect(prepareReusedConversation).toHaveBeenCalledWith(
      kept,
      [{ name: "Skill a", body: "a steps" }],
      true,
      true,
    );
    expect(sendMessage).toHaveBeenCalledWith("task-old", "Summarise my notes", []);
    expect(lastRecordedRun()).toMatchObject({ lastTaskId: "task-old", outcome: "Started" });
  });

  it("creates a conversation when the last one was deleted, and marks it as the first run", async () => {
    dispatchState.tasks = [];
    loadSchedules([
      schedule({
        id: "kept-2",
        sameConversation: true,
        useHistory: false,
        useMemory: true,
        lastTaskId: "task-gone",
      }),
    ]);

    await runDueSchedules(NOW);

    expect(prepareReusedConversation).not.toHaveBeenCalled();
    expect(createDispatchConversation).toHaveBeenCalledWith(
      "Summarise my notes",
      [],
      [],
      "kept-2",
      true,
    );
    expect(saveSystemLine).toHaveBeenCalledWith(
      "session-new",
      expect.objectContaining({ systemType: SCHEDULED_RUN_FRESH, kind: "system" }),
      null,
    );
    expect(lastRecordedRun().lastTaskId).toBe("task-new");
  });

  it("creates the first conversation of a kept schedule that has no last run", async () => {
    loadSchedules([
      schedule({ id: "kept-3", sameConversation: true, useHistory: true, lastTaskId: null }),
    ]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).toHaveBeenCalledTimes(1);
    expect(prepareReusedConversation).not.toHaveBeenCalled();
    expect(saveSystemLine).toHaveBeenCalledWith(
      "session-new",
      expect.objectContaining({ systemType: SCHEDULED_RUN_CONTINUES }),
      null,
    );
  });

  it("writes the run's divider before the goal is sent, with the type for the history setting", async () => {
    dispatchState.tasks = [kept];
    loadSchedules([
      schedule({ id: "kept-4", sameConversation: true, useHistory: true, lastTaskId: "task-old" }),
    ]);

    await runDueSchedules(NOW);

    expect(saveSystemLine).toHaveBeenCalledWith(
      "session-old",
      expect.objectContaining({
        systemType: SCHEDULED_RUN_CONTINUES,
        role: "system",
        timestamp: NOW,
        content: expect.stringMatching(/^Scheduled run · /),
      }),
      null,
    );
    const dividerOrder = saveSystemLine.mock.invocationCallOrder[0];
    expect(dividerOrder).toBeLessThan(sendMessage.mock.invocationCallOrder[0]);
  });

  it("uses the fresh divider when the run does not use the earlier runs", async () => {
    dispatchState.tasks = [kept];
    loadSchedules([
      schedule({ id: "kept-5", sameConversation: true, useHistory: false, lastTaskId: "task-old" }),
    ]);

    await runDueSchedules(NOW);

    expect(prepareReusedConversation).toHaveBeenCalledWith(kept, [], false, true);
    expect(saveSystemLine).toHaveBeenCalledWith(
      "session-old",
      expect.objectContaining({ systemType: SCHEDULED_RUN_FRESH }),
      null,
    );
  });

  it("records the schedule's model on the reused conversation", async () => {
    dispatchState.tasks = [kept];
    loadSchedules([
      schedule({
        id: "kept-6",
        sameConversation: true,
        modelId: "other-model",
        lastTaskId: "task-old",
      }),
    ]);
    modelState.models = [{ name: "other-model", size: "1 GB", source: "hf", precisions: [] }];

    await runDueSchedules(NOW);

    expect(recordModel).toHaveBeenCalledWith("session-old", "other-model");
  });

  it("records the model loaded now on the reused conversation when the schedule names none", async () => {
    dispatchState.tasks = [kept];
    loadSchedules([
      schedule({ id: "kept-7", sameConversation: true, modelId: null, lastTaskId: "task-old" }),
    ]);

    await runDueSchedules(NOW);

    expect(recordModel).toHaveBeenCalledWith("session-old", "loaded-model");
  });

  it("skips the reused conversation while its last run still works, without readying it", async () => {
    dispatchState.tasks = [{ ...kept, status: "running" }];
    loadSchedules([schedule({ id: "kept-8", sameConversation: true, lastTaskId: "task-old" })]);

    await runDueSchedules(NOW);

    expect(prepareReusedConversation).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
    expect(lastRecordedRun().outcome).toBe(PREVIOUS_WORKING_OUTCOME);
  });

  it("keeps a schedule that does not keep runs on a new conversation each run, with no divider", async () => {
    dispatchState.tasks = [kept];
    loadSchedules([schedule({ id: "kept-9", sameConversation: false, lastTaskId: "task-old" })]);

    await runDueSchedules(NOW);

    expect(prepareReusedConversation).not.toHaveBeenCalled();
    expect(createDispatchConversation).toHaveBeenCalledTimes(1);
    expect(saveSystemLine).not.toHaveBeenCalled();
  });

  it("records a failed refresh of the reused conversation as the outcome, without sending the goal", async () => {
    dispatchState.tasks = [kept];
    prepareReusedConversation.mockRejectedValue(new Error("save refused"));
    loadSchedules([schedule({ id: "kept-10", sameConversation: true, lastTaskId: "task-old" })]);

    await runDueSchedules(NOW);

    expect(sendMessage).not.toHaveBeenCalled();
    expect(lastRecordedRun()).toMatchObject({
      lastTaskId: "task-old",
      outcome: "Could not start: save refused",
    });
  });
});

describe("the previous run's result", () => {
  const finishedAt = new Date(2026, 5, 9, 8, 30, 0).getTime();
  const done = task({
    id: "task-old",
    sessionId: "session-old",
    status: "done",
    scheduleId: "sched",
    report: "Prices fell.",
    finishedAt,
  });
  /** The prompt a run sends when the previous run finished at `finishedAt` with the report above. */
  const withPrevious = (goal: string) =>
    `${goal}\n\nResult of the previous run (${new Date(finishedAt).toLocaleString()}), for comparison only. Check again; do not assume it still holds:\nPrices fell.`;

  it("gives a kept conversation's run the previous result after the goal, when the earlier runs are not used", async () => {
    dispatchState.tasks = [done];
    loadSchedules([
      schedule({ id: "prev-1", sameConversation: true, useHistory: false, lastTaskId: "task-old" }),
    ]);

    await runDueSchedules(NOW);

    expect(sendMessage).toHaveBeenCalledWith("task-old", withPrevious("Summarise my notes"), []);
  });

  it("gives a new conversation each run the previous run's result too", async () => {
    dispatchState.tasks = [done];
    loadSchedules([
      schedule({
        id: "prev-2",
        sameConversation: false,
        useHistory: false,
        lastTaskId: "task-old",
      }),
    ]);

    await runDueSchedules(NOW);

    expect(createDispatchConversation).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledWith("task-new", withPrevious("Summarise my notes"), []);
  });

  it("reads the previous report before the kept conversation is readied, which clears it", async () => {
    dispatchState.tasks = [done];
    prepareReusedConversation.mockImplementation(async () => {
      dispatchState.tasks = dispatchState.tasks.map((item) => ({ ...item, report: null }));
    });
    loadSchedules([
      schedule({ id: "prev-3", sameConversation: true, useHistory: false, lastTaskId: "task-old" }),
    ]);

    await runDueSchedules(NOW);

    expect(prepareReusedConversation).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledWith("task-old", withPrevious("Summarise my notes"), []);
  });

  it("sends the plain goal when the run uses the earlier runs as context", async () => {
    dispatchState.tasks = [done];
    loadSchedules([
      schedule({ id: "prev-4", sameConversation: true, useHistory: true, lastTaskId: "task-old" }),
    ]);

    await runDueSchedules(NOW);

    expect(sendMessage).toHaveBeenCalledWith("task-old", "Summarise my notes", []);
  });

  it("sends the plain goal when the previous run did not finish as done", async () => {
    dispatchState.tasks = [{ ...done, status: "failed" }];
    loadSchedules([
      schedule({ id: "prev-5", sameConversation: true, useHistory: false, lastTaskId: "task-old" }),
    ]);

    await runDueSchedules(NOW);

    expect(sendMessage).toHaveBeenCalledWith("task-old", "Summarise my notes", []);
  });

  it("sends the plain goal when the previous run has no report", async () => {
    dispatchState.tasks = [{ ...done, report: null }];
    loadSchedules([
      schedule({ id: "prev-6", sameConversation: true, useHistory: false, lastTaskId: "task-old" }),
    ]);

    await runDueSchedules(NOW);

    expect(sendMessage).toHaveBeenCalledWith("task-old", "Summarise my notes", []);
  });
});

describe("the notes a schedule carries between runs", () => {
  const earlier = task({
    id: "task-old",
    sessionId: "session-old",
    status: "failed",
    scheduleId: "sched",
    notes: "Newest record date: 2026-06-09.",
  });

  it("gives a new conversation the notes of the last run's conversation, whatever its status, before the first request", async () => {
    dispatchState.tasks = [earlier];
    loadSchedules([schedule({ id: "notes-1", sameConversation: false, lastTaskId: "task-old" })]);

    await runDueSchedules(NOW);

    expect(updateTask).toHaveBeenCalledWith("task-new", {
      notes: "Newest record date: 2026-06-09.",
    });
    expect(updateTask.mock.invocationCallOrder[0]).toBeLessThan(
      sendMessage.mock.invocationCallOrder[0],
    );
  });

  it("starts a new conversation with no notes when the last run's conversation has none or was deleted", async () => {
    dispatchState.tasks = [{ ...earlier, notes: "" }];
    loadSchedules([schedule({ id: "notes-2", sameConversation: false, lastTaskId: "task-old" })]);
    await runDueSchedules(NOW);
    dispatchState.tasks = [];
    loadSchedules([schedule({ id: "notes-3", sameConversation: false, lastTaskId: "task-gone" })]);
    await runDueSchedules(NOW);

    expect(updateTask).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it("fails the run, and sends no goal, when the notes cannot be saved to the new conversation", async () => {
    dispatchState.tasks = [earlier];
    updateTask.mockRejectedValueOnce(new Error("database locked"));
    loadSchedules([schedule({ id: "notes-4", sameConversation: false, lastTaskId: "task-old" })]);

    await runDueSchedules(NOW);

    expect(sendMessage).not.toHaveBeenCalled();
    expect(lastRecordedRun().outcome).toBe("Could not start: database locked");
  });

  it("does not clear the notes of a kept conversation when the run does not use the earlier runs", async () => {
    dispatchState.tasks = [earlier];
    loadSchedules([
      schedule({
        id: "notes-5",
        sameConversation: true,
        useHistory: false,
        lastTaskId: "task-old",
      }),
    ]);

    await runDueSchedules(NOW);

    expect(updateTask).not.toHaveBeenCalled();
    expect(prepareReusedConversation).toHaveBeenCalledWith(earlier, [], false, true);
  });
});
