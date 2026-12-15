import type { DbDownloadedModel } from "../services/database";
import type { ModelInfo } from "../types";
import { formatBytes } from "./format";
import { modelSettingsKey } from "./modelSettings";
import { headroomBytes, ramCheck } from "./ramCheck";

/** The RAM a downloaded model needs, as stored with it. Bytes. */
export interface StoredRam {
  /** Weights, compute buffers and the vision projector. Does not depend on the context window. */
  baseBytes: number;
  /** KV cache for the context window saved for the model. */
  contextBytes: number;
  /** True when a flat factor stood in for a measured size, or the model's files could not be read. */
  approximate: boolean;
}

/** RAM figures the model selector reads, taken when it opens. */
export interface RamSnapshot {
  memory: { totalBytes: number; availableBytes: number };
  headroomPercent: number;
  /** The stored RAM per model, keyed by the model's settings key (no `:precision`). */
  ramByModel: Record<string, StoredRam>;
}

/** The RAM of the model the popover has selected, as the popover shows it. */
export interface SelectedRam {
  /** "needed" before the model is loaded, "in use" once it is. */
  heading: "needed" | "in use";
  /** The model's RAM with its approximation mark, for example "~4.20 GB" or "about 4.20 GB". */
  needLabel: string;
  /** Share of the total RAM already in use (0-100). Includes the model when it is loaded. */
  usedPercent: number;
  /** Share of the total RAM this model adds (0-100). Zero when it is loaded: its RAM is in the used share. */
  modelPercent: number;
  /** "warning" when the load would leave less than the headroom free; the text says why. */
  tone: "ok" | "warning";
  /** One line: the RAM left after loading, the free RAM of a loaded model, or the shortfall. */
  status: string;
}

/**
 * The stored RAM of a downloaded model's row, or null until the figure is computed. A missing
 * context share counts as zero.
 */
export function storedRamOfRow(
  row: Pick<DbDownloadedModel, "base_ram_bytes" | "context_ram_bytes" | "ram_approximate">,
): StoredRam | null {
  if (row.base_ram_bytes === null) return null;
  return {
    baseBytes: row.base_ram_bytes,
    contextBytes: row.context_ram_bytes ?? 0,
    approximate: row.ram_approximate ?? false,
  };
}

/** The stored RAM as a short label, for example `RAM ~4.00 GB` or `RAM about 4.00 GB` when approximate. */
export function storedRamLabel(stored: StoredRam): string {
  const size = formatBytes(stored.baseBytes + stored.contextBytes);
  return `RAM ${stored.approximate ? "about " : "~"}${size}`;
}

/**
 * The estimated RAM line in the model settings, for the context window in the field: the stored base
 * plus the KV bytes for that window. `kvBytes` is null while it is read, and the stored context share
 * stands in then. Null when the model has no stored figure.
 */
export function estimatedRamBytes(stored: StoredRam, kvBytes: number | null): number {
  return stored.baseBytes + (kvBytes ?? stored.contextBytes);
}

export function estimatedRamLabel(
  stored: StoredRam | undefined,
  kvBytes: number | null,
): string | null {
  if (!stored) return null;
  const size = formatBytes(estimatedRamBytes(stored, kvBytes));
  return `Estimated RAM: ${stored.approximate ? "about " : "~"}${size}`;
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/**
 * The warning for a load that leaves less than the headroom free. The same wording the popover has always
 * shown, so a model that does not fit reads the same everywhere.
 */
export function ramShortfallText(
  needBytes: number,
  memory: RamSnapshot["memory"],
  headroomPercent: number,
): string {
  const keptFree = formatBytes(headroomBytes(memory.totalBytes, headroomPercent));
  return `Needs ~${formatBytes(needBytes)}, ${formatBytes(memory.availableBytes)} free, ${keptFree} kept free`;
}

/**
 * The RAM the popover's details show for the selected model, or null when it cannot be shown: no snapshot yet,
 * no stored figure, or no total memory to measure against. A loaded model is not checked against the free RAM:
 * its RAM is already out of the free figure, so a second check would count it twice.
 */
export function selectedRamOf(
  snapshot: RamSnapshot | null,
  model: ModelInfo,
  loaded: boolean,
): SelectedRam | null {
  if (!snapshot) return null;
  const stored = snapshot.ramByModel[modelSettingsKey(model.name)];
  if (!stored) return null;

  const { memory, headroomPercent } = snapshot;
  if (memory.totalBytes <= 0) return null;

  const needBytes = stored.baseBytes + stored.contextBytes;
  const share = (bytes: number) => clampPercent((bytes / memory.totalBytes) * 100);
  const usedPercent = share(Math.max(0, memory.totalBytes - memory.availableBytes));
  const needLabel = `${stored.approximate ? "about " : "~"}${formatBytes(needBytes)}`;

  if (loaded) {
    return {
      heading: "in use",
      needLabel,
      usedPercent,
      modelPercent: 0,
      tone: "ok",
      status: `${formatBytes(memory.availableBytes)} free`,
    };
  }

  const modelPercent = Math.min(share(needBytes), clampPercent(100 - usedPercent));
  const check = ramCheck(needBytes, memory.availableBytes, memory.totalBytes, headroomPercent);
  const base = { heading: "needed" as const, needLabel, usedPercent, modelPercent };
  if (check.fits) {
    return {
      ...base,
      tone: "ok",
      status: `Fits: ${formatBytes(check.freeAfterBytes)} stays free`,
    };
  }
  return {
    ...base,
    tone: "warning",
    status: ramShortfallText(needBytes, memory, headroomPercent),
  };
}
