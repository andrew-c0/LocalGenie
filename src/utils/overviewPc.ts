import type { ChatSession, ModelInfo } from "../types";
import { shortName } from "./format";
import { shortModelKey } from "./modelKey";
import { computeLabel } from "./modelPerformance";

/** The model the server runs now, with the facts the card shows about it. */
export interface LoadedModel {
  /** The model's short name, for the card's title. */
  name: string;
  /** The key that compares it with a model's name (no path, no `:precision`). */
  key: string;
  /** The precision the model was loaded with, when known. */
  precision: string | null;
}

/** The precision after the `:` of a model id, such as `Q4_K_M`, or null when the id has none. */
function precisionSuffixOf(id: string): string | null {
  const last = id.split("/").pop() ?? id;
  const colon = last.indexOf(":");
  return colon === -1 ? null : last.slice(colon + 1) || null;
}

/**
 * The loaded model the card shows: the active model when it is loaded, else the first loaded one (the header's rule).
 * Null when no model is loaded. Its precision is the id's suffix, else the first precision of the installed model.
 */
export function loadedModelOf(
  loaded: readonly string[],
  activeModelId: string | null,
  models: readonly ModelInfo[],
): LoadedModel | null {
  const id = activeModelId ?? loaded[0] ?? null;
  if (id === null) return null;
  const key = shortModelKey(id);
  const installed = models.find((model) => shortModelKey(model.name) === key);
  return {
    name: shortName(id),
    key,
    precision: precisionSuffixOf(id) ?? installed?.precisions[0] ?? null,
  };
}

/**
 * The tokens per second of the newest reply the loaded model wrote, in any conversation, or null when no such reply has
 * a time and a token count. Replies of another model do not count: the figure is the loaded model's.
 */
export function lastReplyTokensPerSec(
  sessions: readonly ChatSession[],
  modelKey: string,
): number | null {
  let newest: { at: number; tps: number } | null = null;
  for (const session of sessions) {
    for (const message of session.messages) {
      const stats = message.stats;
      if (message.role !== "assistant" || !stats || !message.modelId) continue;
      if (stats.totalTime <= 0 || stats.tokenCount <= 0) continue;
      if (shortModelKey(message.modelId) !== modelKey) continue;
      if (newest === null || message.timestamp > newest.at) {
        newest = { at: message.timestamp, tps: stats.tokenCount / (stats.totalTime / 1000) };
      }
    }
  }
  return newest?.tps ?? null;
}

/** The figures of the card's memory line: the bytes in use, the total and the share in use. */
export interface MemoryUse {
  usedBytes: number;
  totalBytes: number;
  percent: number;
}

/** Memory in use from the total and the available bytes. Null when the total is unknown. */
export function memoryUseOf(
  memory: { totalBytes: number; availableBytes: number } | null,
): MemoryUse | null {
  if (!memory || memory.totalBytes <= 0) return null;
  const usedBytes = Math.max(0, memory.totalBytes - memory.availableBytes);
  return {
    usedBytes,
    totalBytes: memory.totalBytes,
    percent: Math.min(100, (usedBytes / memory.totalBytes) * 100),
  };
}

/**
 * The facts line under the model's name: compute unit, precision and the last reply's speed, the ones that are known.
 * For example "GPU · Q4_0 · 38 tok/s". Empty when none is known.
 */
export function loadedFactsLineOf(
  compute: string | null,
  precision: string | null,
  tokensPerSec: number | null,
): string {
  const parts: string[] = [];
  const unit = computeLabel(compute);
  if (unit) parts.push(unit);
  if (precision) parts.push(precision);
  if (tokensPerSec !== null) parts.push(`${tokensPerSec.toFixed(0)} tok/s`);
  return parts.join(" · ");
}
