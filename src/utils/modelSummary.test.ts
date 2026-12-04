import { describe, expect, it } from "vitest";
import type { CapabilityEntry } from "../types";
import type { CapabilityRow } from "./modelCapabilities";
import { capabilityChips, capabilityChipTone, factsLine, scanStatusLine } from "./modelSummary";

const rows: CapabilityRow[] = [
  { label: "Engine", value: "llama.cpp (GGUF)" },
  { label: "Architecture", value: "qwen2" },
  { label: "Context length", value: "32,768 tokens" },
  { label: "Quantisation", value: "Q4_K_M" },
  { label: "Thinking", value: "Supported" },
  { label: "Tool calls", value: "Not tested" },
  { label: "Vision", value: "Not supported" },
  { label: "Audio", value: "Not tested" },
];

function entry(probedAt: number, stale = false): CapabilityEntry {
  return { key: "thinking", status: "works", detail: null, probedAt, stale };
}

describe("factsLine", () => {
  it("joins the four facts in order", () => {
    expect(factsLine(rows)).toBe("llama.cpp (GGUF) · qwen2 · 32,768 tokens · Q4_K_M");
  });

  it("reads Unknown for a missing fact", () => {
    expect(factsLine([{ label: "Engine", value: "QAIRT" }])).toBe(
      "QAIRT · Unknown · Unknown · Unknown",
    );
  });
});

describe("capabilityChipTone", () => {
  it("maps each scan state to a tone", () => {
    expect(capabilityChipTone("Supported")).toBe("green");
    expect(capabilityChipTone("Not supported")).toBe("red");
    expect(capabilityChipTone("Not tested")).toBe("default");
  });
});

describe("capabilityChips", () => {
  it("lists the four scan results with their state and tone", () => {
    expect(capabilityChips(rows)).toEqual([
      { label: "Thinking", state: "Supported", tone: "green" },
      { label: "Tool calls", state: "Not tested", tone: "default" },
      { label: "Vision", state: "Not supported", tone: "red" },
      { label: "Audio", state: "Not tested", tone: "default" },
    ]);
  });

  it("reads Not tested when a result row is missing", () => {
    expect(capabilityChips([]).every((chip) => chip.state === "Not tested")).toBe(true);
  });
});

describe("scanStatusLine", () => {
  it("says the model was never scanned", () => {
    expect(scanStatusLine([])).toBe("Not scanned yet");
  });

  it("gives the date of the latest result", () => {
    const day = new Date(2026, 11, 4).getTime();
    const later = day + 3_600_000;
    expect(scanStatusLine([entry(day), entry(later)])).toBe(
      `Scanned ${new Date(later).toLocaleDateString()}`,
    );
  });

  it("warns when some results are out of date", () => {
    const line = scanStatusLine([entry(1_000, true)]);
    expect(line.endsWith("Some results are out of date: scan again.")).toBe(true);
  });
});
