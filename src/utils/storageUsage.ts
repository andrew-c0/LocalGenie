import type { StorageItem, StorageUninstallPolicy } from "../types";
import { formatBytes } from "./format";

/** Friendly text for one storage location, keyed by its backend id. */
export interface StorageText {
  label: string;
  description: string;
}

/** Text for each known backend id. An id not listed here shows its raw id and no description. */
const STORAGE_TEXT: Record<string, StorageText> = {
  database: {
    label: "Application database",
    description: "Chats, settings and benchmarks",
  },
  "playground-models": {
    label: "Playground models",
    description: "Image, upscaling and speech models for the Playground",
  },
  runtimes: {
    label: "Playground runtimes",
    description: "stable-diffusion.cpp and sherpa-onnx",
  },
  "benchmark-files": {
    label: "Benchmark files",
    description: "Files attached to benchmark prompts",
  },
  "geniex-models": {
    label: "GenieX models",
    description: "Chat and OCR models imported into GenieX",
  },
  "geniex-cli": {
    label: "GenieX CLI",
    description: "The GenieX CLI install",
  },
  "server-logs": {
    label: "Server logs",
    description: "GenieX server output kept for the last 7 days",
  },
};

/**
 * The uninstall policies the card groups its rows by, in display order. "always" rows are removed when the app
 * is uninstalled; "optional" rows only when the uninstaller's "Delete the application data" box is ticked. A
 * location with the "never" policy has no group: the card never shows it.
 */
export const STORAGE_POLICIES: ReadonlyArray<StorageUninstallPolicy> = ["always", "optional"];

/** One row of the card, ready to render. */
export interface StorageRowView {
  id: string;
  label: string;
  description: string;
  path: string;
  bytes: number;
  size: string;
}

/** The rows that share one uninstall policy. Empty groups are left out. */
export interface StorageGroupView {
  policy: StorageUninstallPolicy;
  rows: StorageRowView[];
}

/** Everything the card shows: the non-empty groups and the total of the shown rows. */
export interface StorageView {
  groups: StorageGroupView[];
  totalBytes: number;
  total: string;
}

/** The labels of the shown locations, split by what uninstalling does to them. */
export interface UninstallNames {
  /** Removed by uninstalling. */
  removed: string[];
  /** Kept by uninstalling, unless the uninstaller's "Delete the application data" box is ticked. */
  kept: string[];
}

/** The friendly text for a backend id, or the raw id when the id is not known. */
export function storageText(id: string): StorageText {
  return STORAGE_TEXT[id] ?? { label: id, description: "" };
}

/** A row for a location that exists on disk. Locations that do not exist are dropped by `buildStorageView`. */
function toRow(item: StorageItem): StorageRowView {
  const text = storageText(item.id);
  return {
    id: item.id,
    label: text.label,
    description: text.description,
    path: item.path,
    bytes: item.bytes,
    size: formatBytes(item.bytes),
  };
}

/**
 * Turns the backend list into the card's view. Locations that do not exist are hidden, and so are
 * locations with the "never" policy, even if the backend still sends them. The total adds up the
 * rows shown.
 */
export function buildStorageView(items: StorageItem[]): StorageView {
  const shown = items.filter((item) => item.exists && item.uninstall !== "never");
  const groups = STORAGE_POLICIES.map((policy) => ({
    policy,
    rows: shown.filter((item) => item.uninstall === policy).map(toRow),
  })).filter((group) => group.rows.length > 0);
  const totalBytes = shown.reduce((sum, item) => sum + item.bytes, 0);
  return { groups, totalBytes, total: formatBytes(totalBytes) };
}

/**
 * The names of the shown locations, split by uninstall policy. Built from the same groups as the list, so the
 * note under the list and the list itself cannot disagree.
 */
export function uninstallNames(view: StorageView): UninstallNames {
  const namesFor = (policy: StorageUninstallPolicy): string[] =>
    view.groups
      .filter((group) => group.policy === policy)
      .flatMap((group) => group.rows.map((row) => row.label));
  return { removed: namesFor("always"), kept: namesFor("optional") };
}

/**
 * The note on uninstalling: what it removes, then what it keeps unless the uninstaller's data box is ticked.
 * Names are listed in the order the card shows them.
 */
export function uninstallNote(names: UninstallNames): string {
  const removed =
    names.removed.length > 0
      ? `Uninstalling removes ${names.removed.join(", ")}.`
      : "Uninstalling removes none of the locations listed here.";
  if (names.kept.length === 0) return removed;
  return `${removed} Kept unless you tick "Delete the application data" in the uninstaller: ${names.kept.join(", ")}.`;
}
