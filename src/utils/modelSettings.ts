import type {
  ChatSettings,
  ModelInfo,
  ModelLoadParams,
  ModelLoadSettings,
  ServerSettings,
  StoredModelSettings,
} from "../types";
import type { NumberRange } from "./settingProblems";

/** Engine a model runs on: GGUF models use llama.cpp, Qualcomm AI Hub bundles use QAIRT. */
export type ModelEngine = "llama_cpp" | "qairt";

/**
 * The context window a model gets when none is saved: its own length, up to DEFAULT_CONTEXT_CAP.
 * Null when the model's own length is not known.
 */
export function defaultContextFor(nativeContext: number | null): number | null {
  return nativeContext != null ? Math.min(nativeContext, DEFAULT_CONTEXT_CAP) : null;
}

/** Defaults matching the GenieX CLI. */
export const DEFAULT_LOAD_SETTINGS: ModelLoadSettings = {
  ngl: -1,
};

/**
 * The largest default context window. A model with a longer native context uses this when no window
 * is saved, so its KV cache stays small. The stored RAM estimate assumes the same cap.
 */
export const DEFAULT_CONTEXT_CAP = 8192;

/**
 * Context window used by the UI when neither the settings nor the model's GGUF metadata has one. This
 * is the GenieX CLI default. The load sends no window in that case, so the server applies its own.
 */
export const DEFAULT_CONTEXT_WINDOW = 4096;

/**
 * The scan's fixed load settings: GenieX's default context window, so the probes behave the same for
 * every model, whatever the saved settings say. The Rust side has the same recipe value (nctx 4096).
 */
export const SCAN_RECIPE: ModelLoadParams = { nctx: 4096 };

/** App-wide server defaults, used until the Application & Runtime settings are saved. */
export const DEFAULT_SERVER_SETTINGS: ServerSettings = {
  origins: "*",
  keepalive: 300,
};

/**
 * Bounds and slider steps of the sampling and reply-length settings. The model settings and the Dispatch
 * sampling profile both validate with these.
 */
export const SAMPLING_RANGES = {
  temperature: { min: 0, max: 2, step: 0.1 },
  topP: { min: 0, max: 1, step: 0.05 },
  topK: { min: 1, max: 100, step: 1 },
  minP: { min: 0, max: 1, step: 0.01 },
  repetitionPenalty: { min: 1, max: 2, step: 0.01 },
  maxTokens: { min: 256, max: 32768, step: 256 },
} as const;

/**
 * Decimals a repetition penalty is shown with. Its step is 0.01, so the field shows two: the default 1.05 reads as
 * 1.05, not 1.1 (see `spinDisplayValue`).
 */
export const REPETITION_PENALTY_DECIMALS = 2;

/** Speculative decoding types accepted by `geniex serve --spec-type` (one at a time in the UI). */
export const SPEC_TYPES = [
  "draft-mtp",
  "draft-eagle3",
  "draft-simple",
  "ngram-simple",
  "ngram-map-k",
  "ngram-map-k4v",
  "ngram-mod",
  "ngram-cache",
] as const;

/** HTP power modes accepted by `--power-mode`. The server default is `burst`. */
export const POWER_MODES = [
  "low_power_saver",
  "power_saver",
  "high_power_saver",
  "low_balanced",
  "balanced",
  "high_performance",
  "sustained_high_performance",
  "burst",
] as const;

/** True for the speculative types that load a separate draft model. */
export function usesDraftModel(specType: string | undefined): boolean {
  return specType?.startsWith("draft-") ?? false;
}

/** Keys saved by earlier versions in the per-model row. They are server settings now, so never sent. */
const LEGACY_SERVER_KEYS = ["origins", "keepalive"];

/** Keys that are sent with every chat request as load parameters. */
const LOAD_PARAM_KEYS: (keyof ModelLoadParams)[] = [
  "nctx",
  "ngl",
  "compute",
  "powerMode",
  "specType",
  "specDraftModel",
  "specNMax",
  "specNMin",
  "specPMin",
];

/**
 * Key under which a model's settings are saved and read. Strips a `:precision` suffix so
 * `org/repo:W4A16` and `org/repo` share one row.
 */
export function modelSettingsKey(modelId: string): string {
  const colon = modelId.lastIndexOf(":");
  return colon === -1 ? modelId : modelId.slice(0, colon);
}

/** True when two model names refer to the same saved settings row, ignoring any `:precision`. */
export function sameModel(a: string, b: string): boolean {
  return modelSettingsKey(a) === modelSettingsKey(b);
}

/** Engine for a downloaded model. Unknown models are treated as llama.cpp (the GGUF path). */
export function engineOf(model: Pick<ModelInfo, "source"> | undefined): ModelEngine {
  return model?.source === "aihub" ? "qairt" : "llama_cpp";
}

/** Load settings the GenieX server ignores or rejects for this engine and compute target. */
export type LoadSettingKey = "compute" | "nctx" | "ngl" | "spec";

const LLAMA_ONLY = "Applies to llama.cpp (GGUF) models only.";

/**
 * Why a load setting is disabled for this model, or undefined when it applies. Shown as the
 * tooltip on the disabled control.
 */
export function loadSettingDisabledReason(
  key: LoadSettingKey,
  engine: ModelEngine,
  compute: string | undefined,
): string | undefined {
  switch (key) {
    case "compute":
      return engine === "qairt" ? LLAMA_ONLY : undefined;
    case "nctx":
      if (engine === "qairt") {
        return "QAIRT bundles fix the context length when they are compiled. Pull a longer bundle to change it.";
      }
      return undefined;
    case "ngl":
      if (engine === "qairt") return LLAMA_ONLY;
      if (compute === "cpu")
        return "No layers are offloaded on CPU. Choose GPU or NPU to use this.";
      return undefined;
    case "spec":
      return engine === "qairt" ? LLAMA_ONLY : undefined;
  }
}

/** True when the model fixes its own context window (a QAIRT bundle, compiled with it), so no load setting changes it. */
export function hasFixedContext(engine: ModelEngine): boolean {
  return loadSettingDisabledReason("nctx", engine, undefined) !== undefined;
}

/** Why the draft model field is disabled, or undefined when a draft model applies. */
export function draftModelDisabledReason(
  engine: ModelEngine,
  specType: string | undefined,
): string | undefined {
  if (engine === "qairt") return LLAMA_ONLY;
  if (!specType) return "Choose a speculative decoding type first.";
  if (!usesDraftModel(specType)) return "This type does not use a draft model.";
  return undefined;
}

/**
 * Load parameters for a model's chat requests. Disabled settings are left out so the server
 * default applies instead of a value the engine would ignore. The compute target is always the
 * header choice (`fallbackCompute`); a model has no compute setting of its own. The context window is
 * the saved one, else the model's default (`defaultContextFor`: its own length, up to 8K), else left to
 * the server.
 */
export function resolveLoadParams(
  saved: ModelLoadSettings,
  engine: ModelEngine,
  fallbackCompute: string,
  nativeContext: number | null = null,
): ModelLoadParams {
  const merged = { ...DEFAULT_LOAD_SETTINGS, ...saved };
  const compute = fallbackCompute;
  const params: ModelLoadParams = {};
  const nctx = saved.nctx ?? defaultContextFor(nativeContext) ?? undefined;

  if (!loadSettingDisabledReason("compute", engine, compute)) params.compute = compute;
  if (!loadSettingDisabledReason("nctx", engine, compute) && nctx != null) params.nctx = nctx;
  if (!loadSettingDisabledReason("ngl", engine, compute)) params.ngl = merged.ngl;
  if (merged.powerMode) params.powerMode = merged.powerMode;

  if (saved.specType && !loadSettingDisabledReason("spec", engine, compute)) {
    params.specType = saved.specType;
    if (usesDraftModel(saved.specType) && saved.specDraftModel) {
      params.specDraftModel = saved.specDraftModel;
    }
    if (saved.specNMax != null) params.specNMax = saved.specNMax;
    if (saved.specNMin != null) params.specNMin = saved.specNMin;
    if (saved.specPMin != null) params.specPMin = saved.specPMin;
  }
  return params;
}

/**
 * The context window the chat shows for a model: the saved `nctx`, else the model's default (its native
 * context, up to 8K). Null when neither is known. The header and the send path both read it from here.
 */
export function contextWindowFor(
  saved: Partial<ModelLoadSettings>,
  nativeContext: number | null,
): number | null {
  return saved.nctx ?? defaultContextFor(nativeContext);
}

/**
 * Settings for one chat send: the sampling settings plus the model's load parameters.
 */
export function chatSettingsFor(
  stored: StoredModelSettings,
  engine: ModelEngine,
  fallbackCompute: string,
  nativeContext: number | null = null,
): ChatSettings {
  const generation: Record<string, unknown> = { ...stored };
  for (const key of [...LEGACY_SERVER_KEYS, ...LOAD_PARAM_KEYS, "systemBlocks"]) {
    delete generation[key];
  }
  return {
    ...(generation as ChatSettings),
    ...resolveLoadParams(stored, engine, fallbackCompute, nativeContext),
  };
}

/** True when two server setting sets would start the same server. */
export function sameServerOptions(a: ServerSettings | null, b: ServerSettings): boolean {
  if (!a) return false;
  return a.origins === b.origins && a.keepalive === b.keepalive;
}

/**
 * The settings a model reads when it loads. A change to one takes effect the next time the model loads, so the
 * per-model view locks them while that model is loaded. Every other model setting is sent with each request.
 */
export const LOAD_TIME_SETTING_KEYS = [
  "nctx",
  "ngl",
  "powerMode",
  "specType",
  "specDraftModel",
  "specNMax",
  "specNMin",
  "specPMin",
] as const;

export type LoadTimeSettingKey = (typeof LOAD_TIME_SETTING_KEYS)[number];

/** The tooltip on a load-time setting while its model is loaded. */
export const LOAD_TIME_LOCK_REASON =
  "Unload the model to change this setting. It applies the next time the model loads.";

/** The lock reason for each load-time setting, or none of them when the model is not loaded. */
export function loadTimeLocks(loaded: boolean): Partial<Record<LoadTimeSettingKey, string>> {
  if (!loaded) return {};
  return Object.fromEntries(LOAD_TIME_SETTING_KEYS.map((key) => [key, LOAD_TIME_LOCK_REASON]));
}

/** The saved settings that apply at load time. Reset keeps them while the model is loaded. */
export function loadTimeSettingsOf(settings: StoredModelSettings): Partial<StoredModelSettings> {
  const kept: Partial<StoredModelSettings> = {};
  for (const key of LOAD_TIME_SETTING_KEYS) {
    if (settings[key] !== undefined) Object.assign(kept, { [key]: settings[key] });
  }
  return kept;
}

/** The model settings that take a typed number, and so are checked before they are saved. */
export type ModelNumberKey =
  | "nctx"
  | "ngl"
  | "maxTokens"
  | "seed"
  | "topK"
  | "repetitionPenalty"
  | "presencePenalty"
  | "frequencyPenalty"
  | "specNMax"
  | "specNMin"
  | "specPMin";

/**
 * The range a typed number must sit in, and whether an empty field is allowed (it unsets the setting). The context
 * window is capped by the model's own length when that is known.
 */
export function modelNumberRule(
  key: ModelNumberKey,
  nativeContext: number | null,
): { range: NumberRange; optional: boolean } {
  switch (key) {
    case "nctx":
      return {
        range: { label: "Context window", min: 512, max: nativeContext ?? 131072, whole: true },
        optional: false,
      };
    case "ngl":
      return { range: { label: "GPU layers", min: -1, max: 999, whole: true }, optional: false };
    case "maxTokens":
      return {
        range: { label: "Max tokens", ...SAMPLING_RANGES.maxTokens, whole: true },
        optional: true,
      };
    case "seed":
      return {
        range: { label: "Seed", min: 0, max: 4294967295, whole: true },
        optional: true,
      };
    case "topK":
      return { range: { label: "Top K", ...SAMPLING_RANGES.topK, whole: true }, optional: false };
    case "repetitionPenalty":
      return {
        range: { label: "Repetition penalty", ...SAMPLING_RANGES.repetitionPenalty },
        optional: false,
      };
    case "presencePenalty":
      return { range: { label: "Presence penalty", min: -2, max: 2 }, optional: true };
    case "frequencyPenalty":
      return { range: { label: "Frequency penalty", min: -2, max: 2 }, optional: true };
    case "specNMax":
      return { range: { label: "Draft tokens", min: 1, max: 32, whole: true }, optional: true };
    case "specNMin":
      return {
        range: { label: "Min draft tokens", min: 0, max: 32, whole: true },
        optional: true,
      };
    case "specPMin":
      return {
        range: { label: "Min draft probability", min: 0, max: 1 },
        optional: true,
      };
  }
}
