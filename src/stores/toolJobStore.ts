import { create } from "zustand";

/** A tool call that is running in a conversation: what it is, what it does now, and when it started. */
export interface RunningToolCall {
  toolName: string;
  /** A short line about the call's arguments: the prompt, the file name, the text. Empty when there is none. */
  summary: string;
  /** When the call started, in milliseconds since the epoch. */
  startedAt: number;
  /** The stage the call's job is in now. Null until the first stage is known. */
  phase: string | null;
}

interface ToolJobState {
  /** The phase text of the tool job each conversation is waiting on, by session id. Missing when no job runs for it. */
  phases: Record<string, string>;
  /** The tool call each conversation is running, by session id. Missing when no call runs for it. */
  running: Record<string, RunningToolCall>;
  /** Shows the phase of a session's running tool job. The swap manager sets it as the job moves on. */
  setPhase: (sessionId: string, phase: string) => void;
  /** Removes a session's phase once its tool job has ended. */
  clearPhase: (sessionId: string) => void;
  /** Shows a session's tool call as running, from now. Its phase starts empty. */
  startRunning: (
    sessionId: string,
    call: Pick<RunningToolCall, "toolName" | "summary" | "startedAt">,
  ) => void;
  /** Replaces the summary of a session's running call, once its arguments are final (the size and steps of a picture). */
  setRunningSummary: (sessionId: string, summary: string) => void;
  /** Removes a session's running call once it has ended, however it ended. */
  clearRunning: (sessionId: string) => void;
}

/** The running call of a session with `patch` applied. The same map is returned when the session runs no call. */
function patchRunning(
  running: Record<string, RunningToolCall>,
  sessionId: string,
  patch: Partial<RunningToolCall>,
): Record<string, RunningToolCall> {
  const current = running[sessionId];
  if (!current) return running;
  return { ...running, [sessionId]: { ...current, ...patch } };
}

/** The live phase and running call of the tool jobs, read by the tool card while a call runs. */
export const useToolJobStore = create<ToolJobState>((set) => ({
  phases: {},
  running: {},

  setPhase: (sessionId, phase) =>
    set((state) => ({
      phases: { ...state.phases, [sessionId]: phase },
      running: patchRunning(state.running, sessionId, { phase }),
    })),

  clearPhase: (sessionId) =>
    set((state) => {
      const { [sessionId]: _cleared, ...rest } = state.phases;
      return { phases: rest, running: patchRunning(state.running, sessionId, { phase: null }) };
    }),

  startRunning: (sessionId, call) =>
    set((state) => ({
      running: { ...state.running, [sessionId]: { ...call, phase: null } },
    })),

  setRunningSummary: (sessionId, summary) =>
    set((state) => ({ running: patchRunning(state.running, sessionId, { summary }) })),

  clearRunning: (sessionId) =>
    set((state) => {
      const { [sessionId]: _ended, ...rest } = state.running;
      return { running: rest };
    }),
}));
