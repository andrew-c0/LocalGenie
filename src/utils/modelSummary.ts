import type { CapabilityEntry, StatusTone } from "../types";
import type { CapabilityRow } from "./modelCapabilities";

/** The file facts on the summary line, in display order. */
const FACT_LABELS = ["Engine", "Architecture", "Context length", "Quantisation"];
/** The scan results shown as chips, in display order. */
const CHIP_LABELS = ["Thinking", "Tool calls", "Vision", "Audio"];

export interface CapabilityChip {
  label: string;
  /** The scan's wording: "Supported", "Not supported" or "Not tested". */
  state: string;
  tone: StatusTone;
}

/** The facts on one line, joined with a middle dot. A missing fact reads "Unknown". */
export function factsLine(rows: CapabilityRow[]): string {
  return FACT_LABELS.map((label) => rowValue(rows, label) ?? "Unknown").join(" · ");
}

/** The tone of a capability chip: green for supported, red for not supported, neutral otherwise. */
export function capabilityChipTone(state: string): StatusTone {
  switch (state) {
    case "Supported":
      return "green";
    case "Not supported":
      return "red";
    default:
      return "default";
  }
}

/** The scan result chips. A result that is missing reads "Not tested". */
export function capabilityChips(rows: CapabilityRow[]): CapabilityChip[] {
  return CHIP_LABELS.map((label) => {
    const state = rowValue(rows, label) ?? "Not tested";
    return { label, state, tone: capabilityChipTone(state) };
  });
}

/** The scan's status for the model: when it ran, and whether some results are out of date. */
export function scanStatusLine(entries: CapabilityEntry[]): string {
  if (entries.length === 0) return "Not scanned yet";
  const latest = Math.max(...entries.map((entry) => entry.probedAt));
  const scanned = `Scanned ${new Date(latest).toLocaleDateString()}`;
  return entries.some((entry) => entry.stale)
    ? `${scanned}. Some results are out of date: scan again.`
    : scanned;
}

function rowValue(rows: CapabilityRow[], label: string): string | undefined {
  return rows.find((row) => row.label === label)?.value;
}
