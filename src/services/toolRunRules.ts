import type { ApprovalDecision } from "../stores/toolApprovalStore";
import { useToolStore } from "../stores/toolStore";
import type { ChatToolCall, WatchRun } from "../types";
import type { ToolState } from "../utils/toolAccess";

// The rules a tool run follows: who decides its calls, the state and switch of each tool, and how the user is asked.

/**
 * Who decides the calls of one run: the session it belongs to (its grants and its approval requests use it),
 * the state each tool has in this kind of run, which tools are switched on for the session, and how the user is
 * asked about a tool set to Request approval.
 */
export interface RunRules {
  sessionId: string;
  /** The state of a tool in this run: the chat state for a chat, the Dispatch state for a conversation. */
  stateOf: (name: string) => ToolState;
  /** True when the tool is switched on for this run. A tool that is not gets an off result. */
  switchedOn: (name: string) => boolean;
  /** Asks the user about one call. Resolves with the answer. */
  ask: (call: ChatToolCall) => Promise<ApprovalDecision>;
  /** True once the user has stopped the run. An app tool job checks it while it runs. */
  isStopped: () => boolean;
  /** The longest a tool result may be, in characters, in this run. Undefined leaves the backend default. */
  resultMaxChars?: number;
  /**
   * True when `web_fetch` in this run reads a page without checking its robots.txt. Set for a Dispatch run only; a
   * chat run leaves it undefined, so the call goes out as before.
   */
  ignoreRobots?: boolean;
  /**
   * The scheduled Dispatch run a call belongs to, sent with every registry call so `web_fetch` can say what changed
   * since the previous run. Undefined (not sent) for a chat and for a conversation that no schedule started.
   */
  watch?: WatchRun;
}

/** The rules of a run that the caller gives; `runRules` adds the session and the switched-on check. */
export type RunRuleParts = Omit<RunRules, "sessionId" | "switchedOn">;

/**
 * The rules of a run in a session. The caller gives the state of each tool, how the user is asked, the stop check, and
 * the run's options (the result budget and robots.txt handling; none for a chat).
 */
export function runRules(sessionId: string, parts: RunRuleParts): RunRules {
  return {
    ...parts,
    sessionId,
    switchedOn: (name) => useToolStore.getState().isToolEnabledInChat(sessionId, name),
  };
}
