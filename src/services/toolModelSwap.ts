import { useModelStore } from "../stores/modelStore";
import { useToolJobStore } from "../stores/toolJobStore";
import {
  outOfMemoryRetryPhase,
  reloadingPhase,
  unloadingPhase,
  WAITING_FOR_REPLIES_PHASE,
  WAITING_FOR_TOOL_JOB_PHASE,
} from "../utils/appToolPhase";
import { errorMessage } from "../utils/errorMessage";
import { shortName } from "../utils/format";
import {
  memoryBlocked,
  memoryNeededBytes,
  planSwap,
  type SwapPolicy,
} from "../utils/toolModelSwap";
import { activateModel, type ServerCallOptions, unloadModels } from "./modelLoad";
import { acquireExclusive, releaseExclusive } from "./serverLease";
import { getSystemMemory } from "./system";

/**
 * The model swap manager. Every tool job that needs the Playground (an image, a speech clip) runs through `runToolJob`:
 * one at a time across Chat and Dispatch, in the order they were asked for. When the job needs the memory the chat
 * model holds, the chat model is unloaded first and reloaded after the job, whatever the job's result.
 *
 * Free memory is only read once, so it can disagree with the job's own check. When a job that ran with the chat model
 * still loaded reports that it ran out of memory (`ranOutOfMemory`), the job runs once more with the chat model
 * unloaded and reloaded after it. A job that already ran unloaded is not retried.
 */

/** What a job's `run` is given: a way to show the job's own phase (for example its sampling step). */
export interface ToolJobContext {
  reportPhase: (phase: string) => void;
}

export interface ToolJobRequest<T> {
  /** The conversation the job belongs to. Its phase is shown while the job runs. */
  sessionId: string;
  /** What the job is, as a noun phrase for the requests that wait for it (e.g. "image generation"). */
  label: string;
  /** Size of the job's model files, in bytes. Decides whether the chat model is freed. */
  modelBytes: number;
  policy: SwapPolicy;
  /** Shows the phases too, in addition to the phase store. */
  onPhase?: (phase: string) => void;
  /** True once the user has stopped the conversation's tools. Checked before the job starts and before a retry. */
  isStopped: () => boolean;
  /**
   * True when the value the job resolved with says it ran out of memory. Such a job that ran with the chat model
   * loaded is run again once, with the chat model unloaded.
   */
  ranOutOfMemory?: (value: T) => boolean;
  run: (context: ToolJobContext) => Promise<T>;
}

/** A chat model that could not be loaded again after a job. The job's own result is still kept. */
export interface RestoreFailure {
  modelName: string;
  message: string;
}

/**
 * The chat model while a job ran: none was loaded, it was unloaded for the job, or it stayed loaded (the job ran with
 * the memory that was free).
 */
export type ChatModelDuringRun = "none" | "unloaded" | "kept";

/**
 * How a job ended in the manager: stopped before it started, blocked by memory (no chat model to free and too little
 * free memory), or run. A run keeps the job's value, the chat model's state during the run, and a restore failure when
 * the chat model did not come back.
 */
export type ToolJobOutcome<T> =
  | { kind: "stopped" }
  | { kind: "blocked"; neededBytes: number; freeBytes: number }
  | { kind: "ran"; value: T; chatModel: ChatModelDuringRun; restoreError: RestoreFailure | null };

type Attempt<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** The swap's own unload and restore run under its exclusive lease, so the model layer skips its check for them. */
const SWAP_CALL: ServerCallOptions = { duringToolSwap: true };

/** The queue: every job starts after the one before it has ended. It never rejects, so one failed job does not stop the rest. */
let queue: Promise<void> = Promise.resolve();
/** Jobs asked for and not yet ended. A job that finds one ahead of it shows the waiting phase. */
let jobsPending = 0;

/**
 * Runs a tool job after the jobs before it. Resolves with how it ended; it rejects only when the job's own `run`
 * throws, after the chat model has been restored.
 */
export function runToolJob<T>(request: ToolJobRequest<T>): Promise<ToolJobOutcome<T>> {
  if (jobsPending > 0) reportPhase(request, WAITING_FOR_TOOL_JOB_PHASE);
  jobsPending += 1;
  const turn = queue.then(() => runQueued(request));
  queue = turn.then(
    () => undefined,
    () => undefined,
  );
  return turn;
}

function reportPhase<T>(request: ToolJobRequest<T>, phase: string): void {
  useToolJobStore.getState().setPhase(request.sessionId, phase);
  request.onPhase?.(phase);
}

async function runQueued<T>(request: ToolJobRequest<T>): Promise<ToolJobOutcome<T>> {
  try {
    if (request.isStopped()) return { kind: "stopped" };
    const chatModel = useModelStore.getState().activeModelId;
    const freeBytes = await readFreeMemory();
    if (memoryBlocked(chatModel, request.modelBytes, freeBytes)) {
      return {
        kind: "blocked",
        neededBytes: memoryNeededBytes(request.modelBytes),
        freeBytes: freeBytes ?? 0,
      };
    }
    const freed = planSwap(chatModel, request.policy, request.modelBytes, freeBytes)
      ? chatModel
      : null;
    if (freed !== null) return await runExclusively(request, freed);
    const first = await runSwapped(request, null, chatModel);
    return await retryOutOfMemory(request, chatModel, first);
  } finally {
    useToolJobStore.getState().clearPhase(request.sessionId);
    jobsPending -= 1;
  }
}

/**
 * Runs a job that ran out of memory once more, with the chat model unloaded. Only a job that ran with the chat model
 * loaded (`kept`) is retried, and not when the user has stopped the conversation since. Otherwise the outcome stands.
 */
async function retryOutOfMemory<T>(
  request: ToolJobRequest<T>,
  chatModel: string | null,
  outcome: ToolJobOutcome<T>,
): Promise<ToolJobOutcome<T>> {
  if (outcome.kind !== "ran" || outcome.chatModel !== "kept" || chatModel === null) return outcome;
  if (!request.ranOutOfMemory?.(outcome.value) || request.isStopped()) return outcome;
  reportPhase(request, outOfMemoryRetryPhase(shortName(chatModel)));
  return runExclusively(request, chatModel);
}

/**
 * Takes the server exclusively, once the replies running on it have finished, then runs the swap. The lease is
 * released after the restore, so new requests wait for the whole swap. A job stopped while it waits never swaps.
 */
async function runExclusively<T>(
  request: ToolJobRequest<T>,
  chatModel: string,
): Promise<ToolJobOutcome<T>> {
  const taken = await acquireExclusive(request.label, request.isStopped, () =>
    reportPhase(request, WAITING_FOR_REPLIES_PHASE),
  );
  if (!taken) return { kind: "stopped" };
  try {
    return await runSwapped(request, chatModel, chatModel);
  } finally {
    releaseExclusive();
  }
}

/**
 * Runs the job, with the chat model `freed` unloaded before it when it is not null. `chatModel` is the chat model
 * loaded when the job started, or null. The chat model is reloaded after the job whatever happened, so a failed job
 * cannot leave the conversation without its model.
 */
async function runSwapped<T>(
  request: ToolJobRequest<T>,
  freed: string | null,
  chatModel: string | null,
): Promise<ToolJobOutcome<T>> {
  const report = (phase: string) => reportPhase(request, phase);
  const attempt = await attemptAsync(async () => {
    if (freed !== null) {
      report(unloadingPhase(shortName(freed)));
      await unloadModels(SWAP_CALL);
    }
    return request.run({ reportPhase: report });
  });
  const restoreError = freed === null ? null : await restoreChat(freed, report);
  if (!attempt.ok) throw attempt.error;
  return {
    kind: "ran",
    value: attempt.value,
    chatModel: chatModelDuringRun(freed, chatModel),
    restoreError,
  };
}

function chatModelDuringRun(freed: string | null, chatModel: string | null): ChatModelDuringRun {
  if (freed !== null) return "unloaded";
  return chatModel === null ? "none" : "kept";
}

/** Loads the chat model again with its saved settings. Resolves with the failure, or null when it loaded. */
async function restoreChat(
  modelName: string,
  report: (phase: string) => void,
): Promise<RestoreFailure | null> {
  const name = shortName(modelName);
  report(reloadingPhase(name));
  try {
    await activateModel(modelName, undefined, SWAP_CALL);
    return null;
  } catch (error) {
    return { modelName: name, message: errorMessage(error, "the load failed.") };
  }
}

/** Free RAM in bytes, or null when it cannot be read. An unknown amount never blocks a job. */
async function readFreeMemory(): Promise<number | null> {
  try {
    return (await getSystemMemory()).availableBytes;
  } catch (err) {
    console.warn("[tools] Free memory is unknown:", err);
    return null;
  }
}

async function attemptAsync<T>(fn: () => Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (error) {
    return { ok: false, error };
  }
}
