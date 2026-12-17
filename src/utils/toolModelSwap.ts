/**
 * Pure rules for the model swap: when a tool job frees the chat model, and how much memory a job needs. No state
 * and no I/O here; the swap manager in services uses these.
 */

import { GIB } from "./format";

/** When a tool job frees the chat model: only when memory is short, or for every job. */
export type SwapPolicy = "whenShort" | "always";

export const SWAP_POLICY_DEFAULT: SwapPolicy = "whenShort";

/** The Settings label of each policy. */
export const SWAP_POLICY_LABEL: Record<SwapPolicy, string> = {
  whenShort: "Only when memory is short",
  always: "Always",
};

/** The job's files are scaled by this, to leave room for the process around them. */
const MODEL_SCALE = 1.5;
/** Free memory kept on top of the scaled files, for the rest of the system. */
const HEADROOM_BYTES = 1.5 * GIB;

/** Free memory a job needs: its files scaled, plus the headroom. */
export function memoryNeededBytes(modelBytes: number): number {
  return modelBytes * MODEL_SCALE + HEADROOM_BYTES;
}

/** True when the job should swap under the policy. `always` swaps; `whenShort` swaps when the free memory is short. */
export function shouldSwap(
  policy: SwapPolicy,
  modelBytes: number,
  availableBytes: number,
): boolean {
  return policy === "always" || availableBytes < memoryNeededBytes(modelBytes);
}

/**
 * True when the chat model is freed for the job. With no chat model there is nothing to free. With free memory
 * unknown (null) the chat model is freed, to be safe.
 */
export function planSwap(
  chatModel: string | null,
  policy: SwapPolicy,
  modelBytes: number,
  availableBytes: number | null,
): boolean {
  if (chatModel === null) return false;
  if (availableBytes === null) return true;
  return shouldSwap(policy, modelBytes, availableBytes);
}

/**
 * True when the job cannot run at all: no chat model to free, and the free memory is below what the job needs.
 * Unknown free memory never blocks.
 */
export function memoryBlocked(
  chatModel: string | null,
  modelBytes: number,
  availableBytes: number | null,
): boolean {
  return (
    chatModel === null && availableBytes !== null && availableBytes < memoryNeededBytes(modelBytes)
  );
}

/** The saved policy, or the default when the stored value is not a known policy. */
export function parseSwapPolicy(raw: unknown): SwapPolicy {
  return raw === "always" ? "always" : SWAP_POLICY_DEFAULT;
}
