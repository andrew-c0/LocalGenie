import { create } from "zustand";

interface ToolJobState {
  /** The phase text of the tool job each conversation is waiting on, by session id. Missing when no job runs for it. */
  phases: Record<string, string>;
  /** Shows the phase of a session's running tool job. The swap manager sets it as the job moves on. */
  setPhase: (sessionId: string, phase: string) => void;
  /** Removes a session's phase once its tool job has ended. */
  clearPhase: (sessionId: string) => void;
}

/** The live phase of the tool jobs, read by the tool card while a call runs. */
export const useToolJobStore = create<ToolJobState>((set) => ({
  phases: {},

  setPhase: (sessionId, phase) =>
    set((state) => ({ phases: { ...state.phases, [sessionId]: phase } })),

  clearPhase: (sessionId) =>
    set((state) => {
      const { [sessionId]: _cleared, ...rest } = state.phases;
      return { phases: rest };
    }),
}));
