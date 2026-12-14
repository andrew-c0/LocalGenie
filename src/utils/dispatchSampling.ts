import type { StoredModelSettings } from "../types";
import { contextWindowFor, SAMPLING_RANGES } from "./modelSettings";

/** Preference key: the Dispatch sampling profile, stored as JSON. */
export const DISPATCH_SAMPLING_KEY = "dispatch_sampling";

/**
 * The smallest Dispatch context window, in tokens. The rules, the tools and the skills a Dispatch request sends take
 * a large share of a smaller window, so a Dispatch conversation never runs on less.
 */
export const DISPATCH_MIN_CONTEXT = 8192;

/**
 * The settings every Dispatch conversation runs with, whatever model is loaded. An optional field left
 * unset keeps the model's own value. The context window is the one load setting a profile may set: it
 * replaces the model's `nctx` for Dispatch (see `withDispatchWindow`). Other load settings (compute, GPU
 * layers) are never part of it.
 */
export type DispatchSampling = {
  temperature: number;
  topP: number;
  repetitionPenalty: number;
  topK?: number;
  minP?: number;
  maxTokens?: number;
  /** The context window in tokens. Unset keeps the model's window. */
  contextWindow?: number;
};

/** Used until the user saves a profile, and when the stored one is not valid. */
export const DISPATCH_SAMPLING_DEFAULTS: DispatchSampling = {
  temperature: 0.3,
  topP: 0.9,
  repetitionPenalty: 1.05,
};

/** Bounds and the spin step of the Dispatch context window, in tokens. The minimum is DISPATCH_MIN_CONTEXT. */
export const DISPATCH_CONTEXT_RANGE = {
  min: DISPATCH_MIN_CONTEXT,
  max: 131072,
  step: 512,
} as const;

const REQUIRED_KEYS = ["temperature", "topP", "repetitionPenalty"] as const;
const OPTIONAL_KEYS = ["topK", "minP", "maxTokens", "contextWindow"] as const;
const WHOLE_NUMBER_KEYS: ReadonlySet<keyof DispatchSampling> = new Set([
  "topK",
  "maxTokens",
  "contextWindow",
]);

/** The bounds of every profile field: the model settings' ranges, plus the context window. */
const RANGES: Record<keyof DispatchSampling, { min: number; max: number }> = {
  ...SAMPLING_RANGES,
  contextWindow: DISPATCH_CONTEXT_RANGE,
};

const LABELS: Record<keyof DispatchSampling, string> = {
  temperature: "Temperature",
  topP: "Top P",
  repetitionPenalty: "Repetition penalty",
  topK: "Top K",
  minP: "Min P",
  maxTokens: "Max tokens",
  contextWindow: "Context window",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True when the value is a number inside the bounds for that key (whole for Top K, Max tokens and the window). */
function isInRange(key: keyof DispatchSampling, value: unknown): boolean {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (WHOLE_NUMBER_KEYS.has(key) && !Number.isInteger(value)) return false;
  const range = RANGES[key];
  return value >= range.min && value <= range.max;
}

function rangeMessage(key: keyof DispatchSampling): string {
  const range = RANGES[key];
  const whole = WHOLE_NUMBER_KEYS.has(key) ? " (a whole number)" : "";
  return `${LABELS[key]} must be between ${range.min} and ${range.max}${whole}.`;
}

/**
 * Why a profile is not valid, as a message for the card, or null when it is. The three required fields must
 * be set. An optional field may be left out (undefined), but when it is set it must be in range.
 */
export function dispatchSamplingProblem(profile: Record<string, unknown>): string | null {
  for (const key of REQUIRED_KEYS) {
    if (!isInRange(key, profile[key])) return rangeMessage(key);
  }
  for (const key of OPTIONAL_KEYS) {
    const value = profile[key];
    if (value !== undefined && !isInRange(key, value)) return rangeMessage(key);
  }
  return null;
}

/** The fields of a profile a row edits. */
export type DispatchSamplingKey = keyof DispatchSampling;

const REQUIRED_KEY_SET: ReadonlySet<DispatchSamplingKey> = new Set(REQUIRED_KEYS);

/**
 * Why one field of a profile cannot be saved, or null when it can. A required field cannot be empty. An optional field
 * may be empty (null), which unsets it; a number must sit in its bounds.
 */
export function dispatchFieldProblem(
  key: DispatchSamplingKey,
  value: number | null,
): string | null {
  if (value === null) return REQUIRED_KEY_SET.has(key) ? rangeMessage(key) : null;
  return isInRange(key, value) ? null : rangeMessage(key);
}

function numberAt(
  source: Record<string, unknown>,
  key: keyof DispatchSampling,
): number | undefined {
  const value = source[key];
  return typeof value === "number" ? value : undefined;
}

/**
 * A stored window below the minimum raised to it. Profiles saved before the minimum was 8K may hold a smaller one
 * (4096, say); they keep their other fields rather than reading as the defaults.
 */
function raiseLowWindow(stored: Record<string, unknown>): Record<string, unknown> {
  const window = stored.contextWindow;
  if (typeof window === "number" && window < DISPATCH_MIN_CONTEXT) {
    return { ...stored, contextWindow: DISPATCH_MIN_CONTEXT };
  }
  return stored;
}

/**
 * The profile from a stored value. A value that is missing or not an object reads as the defaults. A stored window
 * below the minimum is raised to it. Any other field out of range reads the defaults as a whole, so a bad value
 * never mixes with good ones.
 */
export function parseDispatchSampling(stored: unknown): DispatchSampling {
  if (!isRecord(stored)) return { ...DISPATCH_SAMPLING_DEFAULTS };
  const profile = raiseLowWindow(stored);
  if (dispatchSamplingProblem(profile) !== null) return { ...DISPATCH_SAMPLING_DEFAULTS };
  return {
    temperature: numberAt(profile, "temperature") ?? DISPATCH_SAMPLING_DEFAULTS.temperature,
    topP: numberAt(profile, "topP") ?? DISPATCH_SAMPLING_DEFAULTS.topP,
    repetitionPenalty:
      numberAt(profile, "repetitionPenalty") ?? DISPATCH_SAMPLING_DEFAULTS.repetitionPenalty,
    topK: numberAt(profile, "topK"),
    minP: numberAt(profile, "minP"),
    maxTokens: numberAt(profile, "maxTokens"),
    contextWindow: numberAt(profile, "contextWindow"),
  };
}

/** True when two profiles hold the same values. An unset optional field equals another unset one. */
export function sameDispatchSampling(a: DispatchSampling, b: DispatchSampling): boolean {
  return [...REQUIRED_KEYS, ...OPTIONAL_KEYS].every((key) => a[key] === b[key]);
}

/**
 * The model's settings with the Dispatch profile on top. An optional field the profile leaves unset keeps the
 * model's value. The chat's own overrides are applied after this, so they still win. The context window is not
 * part of this merge: it is applied with `withDispatchWindow`, which the send path also needs for the window.
 */
export function withDispatchSampling(
  settings: StoredModelSettings,
  profile: DispatchSampling,
): StoredModelSettings {
  return {
    ...settings,
    temperature: profile.temperature,
    topP: profile.topP,
    repetitionPenalty: profile.repetitionPenalty,
    ...(profile.topK !== undefined ? { topK: profile.topK } : {}),
    ...(profile.minP !== undefined ? { minP: profile.minP } : {}),
    ...(profile.maxTokens !== undefined ? { maxTokens: profile.maxTokens } : {}),
  };
}

/**
 * The window a Dispatch run loads a model with, when the window is not fixed. It is the profile's window, else the
 * model's own window (`modelWindow`, null when unknown). It is never below DISPATCH_MIN_CONTEXT, and it is clamped to
 * the model's native context when that is known, so a model that cannot reach the minimum runs at its native length
 * (see `dispatchWindowReason`).
 */
export function dispatchWindowOf(
  profile: DispatchSampling,
  modelWindow: number | null,
  nativeContext: number | null,
): number {
  const requested = profile.contextWindow ?? modelWindow ?? DISPATCH_MIN_CONTEXT;
  const atLeastMinimum = Math.max(DISPATCH_MIN_CONTEXT, requested);
  return nativeContext === null ? atLeastMinimum : Math.min(atLeastMinimum, nativeContext);
}

/**
 * The model's load settings with the Dispatch window in `nctx`. A QAIRT bundle fixes its window when it is compiled,
 * so `fixedWindow` leaves the settings as they are. Nothing else changes.
 */
export function withDispatchWindow<T extends Pick<StoredModelSettings, "nctx">>(
  settings: T,
  profile: DispatchSampling,
  nativeContext: number | null,
  fixedWindow: boolean,
): T {
  if (fixedWindow) return settings;
  const modelWindow = contextWindowFor(settings, nativeContext);
  return { ...settings, nctx: dispatchWindowOf(profile, modelWindow, nativeContext) };
}

/**
 * Why a Dispatch turn cannot run on a window of this size, or null when it can. The window is the model's run window
 * (`ModelRun.contextWindow`), already clamped to the native context. Null when the window is not known.
 */
export function dispatchWindowReason(
  windowTokens: number | null,
  modelName: string,
): string | null {
  if (windowTokens === null || windowTokens >= DISPATCH_MIN_CONTEXT) return null;
  return `Dispatch needs a context window of at least ${DISPATCH_MIN_CONTEXT} tokens, and ${modelName} supports only ${windowTokens}.`;
}
