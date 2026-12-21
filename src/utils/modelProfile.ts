import type {
  CapabilityEntry,
  CapabilityKey,
  ModelCapabilities,
  ModelLoadSettings,
} from "../types";
import { formatDate } from "./dateTime";
import { formatGigabytes, formatWhole } from "./format";
import type { CapabilityBadgeId } from "./modelCapabilities";
import { estimatedRamBytes, type StoredRam } from "./modelRam";
import { contextWindowFor, DEFAULT_CONTEXT_CAP, type ModelEngine } from "./modelSettings";

/** The reply length the server uses when Max tokens is empty. The Max tokens field's help says the same. */
export const SERVER_DEFAULT_MAX_TOKENS = 2048;

/**
 * What a capability chip says about the model. `works` and `notSupported` come from a fresh scan result.
 * `likely` and `notConfirmed` come from the model file's guess, which is never a fact. `notTested` means
 * there is nothing to go on.
 */
export type CapabilityState = "works" | "notSupported" | "likely" | "notConfirmed" | "notTested";

interface ChipSpec {
  id: CapabilityBadgeId;
  label: string;
  /** The scan result that confirms this capability. */
  scanKey: CapabilityKey;
  /** What the capability does, for the tooltip. */
  description: string;
  /** The model file's guess: true for likely, false for not suggested, null when the file does not say. */
  hint: (caps: ModelCapabilities) => boolean | null;
}

/** The chips in display order: tools, thinking, vision, audio. */
const CHIP_SPECS: ChipSpec[] = [
  {
    id: "tools",
    label: "Tools",
    scanKey: "toolCalls",
    description: "Tools: the model can call the tools the app offers it.",
    hint: (caps) => caps.toolCallHint,
  },
  {
    id: "thinking",
    label: "Thinking",
    scanKey: "thinking",
    description: "Thinking: the model reasons before it answers, with Think Mode on.",
    hint: (caps) => caps.thinkingHint,
  },
  {
    id: "vision",
    label: "Vision",
    scanKey: "vision",
    description: "Vision: the model reads pictures. It needs its vision projector file.",
    hint: (caps) => caps.hasVisionProjector,
  },
  {
    id: "audio",
    label: "Audio",
    scanKey: "audio",
    description: "Audio: the model takes audio input. It needs its audio encoder file.",
    hint: (caps) => caps.hasAudioEncoder,
  },
];

const STATE_LABEL: Record<CapabilityState, string> = {
  works: "Works",
  notSupported: "Not supported",
  likely: "Likely",
  notConfirmed: "Not confirmed",
  notTested: "Not tested",
};

const STATE_SENTENCE: Record<CapabilityState, string> = {
  works: "Works: a scan confirmed it on this model.",
  notSupported: "Not supported: the scan did not find it working on this model.",
  likely: "Likely: the model file suggests it. Not verified, so scan the model to check.",
  notConfirmed: "Not confirmed: the model file does not suggest it, and no scan has shown it.",
  notTested: "Not tested: scan the model to check it.",
};

const STALE_NOTE = "The scan results are out of date: scan again.";

/** One capability chip: its label, its state as text, and the tooltip that explains both. */
export interface ProfileChip {
  id: CapabilityBadgeId;
  label: string;
  state: CapabilityState;
  /** The state as short text, for example "Works". The state is never shown by colour alone. */
  stateLabel: string;
  /** What the capability does, then what the state means. */
  tooltip: string;
}

/**
 * The state of one capability. A fresh scan result decides it. Without one (none, or a stale one), the
 * model file's guess stands in, and says so through `likely` or `notConfirmed`.
 */
export function capabilityState(
  entry: CapabilityEntry | undefined,
  hint: boolean | null,
): CapabilityState {
  if (entry && !entry.stale) {
    return entry.status === "works" ? "works" : "notSupported";
  }
  if (hint === true) return "likely";
  if (hint === false) return "notConfirmed";
  return "notTested";
}

/** The capability chips for one model, in display order. `scan` is the stored results keyed by setting. */
export function profileChips(
  caps: ModelCapabilities,
  scan: Partial<Record<CapabilityKey, CapabilityEntry>>,
): ProfileChip[] {
  return CHIP_SPECS.map((spec) => {
    const entry = scan[spec.scanKey];
    const state = capabilityState(entry, spec.hint(caps));
    const sentences = [spec.description, STATE_SENTENCE[state]];
    if (entry?.stale) sentences.push(STALE_NOTE);
    return {
      id: spec.id,
      label: spec.label,
      state,
      stateLabel: STATE_LABEL[state],
      tooltip: sentences.join(" "),
    };
  });
}

/** The engine's name as the header shows it. */
export function engineLabel(engine: ModelEngine): string {
  return engine === "qairt" ? "QAIRT" : "llama.cpp";
}

/** "scanned <date>" from the latest result, or "not scanned". Says so when some results are out of date. */
export function scanLine(entries: CapabilityEntry[]): string {
  if (entries.length === 0) return "not scanned";
  const latest = Math.max(...entries.map((entry) => entry.probedAt));
  const line = `scanned ${formatDate(latest) ?? ""}`;
  return entries.some((entry) => entry.stale) ? `${line} (some results are out of date)` : line;
}

/** The header's secondary line: "quantisation · engine · size on disk · scanned <date>". Unknown parts say so. */
export function profileFactsLine(facts: {
  quantisation: string | null;
  engine: ModelEngine;
  sizeOnDisk: string | null;
  entries: CapabilityEntry[];
}): string {
  return [
    facts.quantisation ?? "Quantisation unknown",
    engineLabel(facts.engine),
    facts.sizeOnDisk ?? "Size unknown",
    scanLine(facts.entries),
  ].join(" · ");
}

/** A bar's text, its fill from 0 to 1 (null when no bar is drawn), and a note under it. */
export interface LimitFigure {
  text: string;
  fraction: number | null;
  note: string | null;
}

/**
 * The context window in tokens the model runs with. A QAIRT bundle fixes its own window, so its native length
 * is used. Otherwise the saved window applies, else the model's default. Null when neither is known.
 */
export function profileContextWindow(
  engine: ModelEngine,
  saved: Partial<ModelLoadSettings>,
  nativeContext: number | null,
): number | null {
  return engine === "qairt" ? nativeContext : contextWindowFor(saved, nativeContext);
}

function contextNote(engine: ModelEngine, savedWindow: number | undefined): string | null {
  if (engine === "qairt") return "Fixed by the QAIRT bundle.";
  if (savedWindow === undefined) {
    return `Default: the model's length, up to ${formatWhole(DEFAULT_CONTEXT_CAP)} tokens.`;
  }
  return null;
}

/** The context window against the model's native maximum. Unknown values read as unknown, with no bar. */
export function contextLimit(
  engine: ModelEngine,
  saved: Partial<ModelLoadSettings>,
  nativeContext: number | null,
): LimitFigure {
  const windowTokens = profileContextWindow(engine, saved, nativeContext);
  if (windowTokens === null) return { text: "Unknown", fraction: null, note: null };
  if (nativeContext === null) {
    return {
      text: `${formatWhole(windowTokens)} tokens`,
      fraction: null,
      note: "The model's maximum length is unknown.",
    };
  }
  return {
    text: `${formatWhole(windowTokens)} of ${formatWhole(nativeContext)} tokens`,
    fraction: Math.min(1, windowTokens / nativeContext),
    note: contextNote(engine, saved.nctx),
  };
}

/**
 * The longest reply against the context window. An empty Max tokens setting is the server default, so the bar
 * stays empty and the text names that default.
 */
export function replyLimit(
  maxTokens: number | undefined,
  windowTokens: number | null,
): LimitFigure {
  if (maxTokens === undefined) {
    return {
      text: `Server default: ${formatWhole(SERVER_DEFAULT_MAX_TOKENS)} tokens`,
      fraction: 0,
      note: null,
    };
  }
  if (windowTokens === null) {
    return {
      text: `${formatWhole(maxTokens)} tokens`,
      fraction: null,
      note: "The context window is unknown.",
    };
  }
  return {
    text: `${formatWhole(maxTokens)} of ${formatWhole(windowTokens)} tokens`,
    fraction: Math.min(1, maxTokens / windowTokens),
    note: null,
  };
}

/** The memory tile: the estimate for the load settings, and the installed total when it is known. */
export interface MemoryText {
  value: string;
  sub: string;
}

/**
 * The RAM estimate in gigabytes. `kvBytes` is the context memory for the window in the field, or null while it is
 * read (the stored share stands in then). The sub line says it is an estimate.
 */
export function memoryText(
  stored: StoredRam | undefined,
  kvBytes: number | null,
  totalBytes: number | null,
): MemoryText {
  if (!stored) {
    return { value: "Not estimated", sub: "The model's files have no RAM figure yet." };
  }
  const about = stored.approximate ? "about " : "";
  const installed =
    totalBytes === null
      ? "installed memory unknown"
      : `of ${formatGigabytes(totalBytes)} installed`;
  return {
    value: `${about}${formatGigabytes(estimatedRamBytes(stored, kvBytes))}`,
    sub: `Estimate for the load settings · ${installed}`,
  };
}
