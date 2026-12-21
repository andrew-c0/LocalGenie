import { create } from "zustand";
import { errorMessage } from "../utils/errorMessage";
import {
  initialStartupSteps,
  markStepDone,
  markStepFailed,
  markStepRunning,
  type StartupStepId,
  type StartupSteps,
} from "../utils/startupSteps";

/** The work of one startup step. It throws on failure; the store records the outcome. */
export type StartupTask = () => Promise<void>;

interface StartupState {
  steps: StartupSteps;
  /** The task each step last ran, so Try again can run it again. */
  tasks: Partial<Record<StartupStepId, StartupTask>>;
  /**
   * Runs one step and records running, then done or failed. Never rejects: a failure is kept here and shown
   * by `StartupStatus`, and the startup that follows carries on.
   */
  runStep: (id: StartupStepId, task: StartupTask) => Promise<void>;
  /** Runs a step again with the task it ran last. */
  retryStep: (id: StartupStepId) => Promise<void>;
}

/** The startup steps' outcomes. The reads themselves live in `AppBootstrap` and the setup store. */
export const useStartupStore = create<StartupState>((set, get) => ({
  steps: initialStartupSteps(),
  tasks: {},

  runStep: async (id, task) => {
    set((state) => ({
      steps: markStepRunning(state.steps, id),
      tasks: { ...state.tasks, [id]: task },
    }));
    try {
      await task();
      set((state) => ({ steps: markStepDone(state.steps, id) }));
    } catch (err) {
      set((state) => ({ steps: markStepFailed(state.steps, id, errorMessage(err)) }));
    }
  },

  retryStep: async (id) => {
    const task = get().tasks[id];
    if (task) await get().runStep(id, task);
  },
}));
