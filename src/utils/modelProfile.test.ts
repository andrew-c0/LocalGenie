import { describe, expect, it } from "vitest";
import type { CapabilityEntry, ModelCapabilities } from "../types";
import { formatDate } from "./dateTime";
import {
  capabilityState,
  contextLimit,
  engineLabel,
  memoryText,
  profileChips,
  profileContextWindow,
  profileFactsLine,
  replyLimit,
  SERVER_DEFAULT_MAX_TOKENS,
  scanLine,
} from "./modelProfile";
import type { StoredRam } from "./modelRam";

const GB = 1_073_741_824;

function entry(
  status: CapabilityEntry["status"],
  overrides: Partial<CapabilityEntry> = {},
): CapabilityEntry {
  return {
    key: "thinking",
    status,
    detail: null,
    probedAt: new Date(2026, 11, 4).getTime(),
    stale: false,
    ...overrides,
  };
}

const caps: ModelCapabilities = {
  engine: "llama_cpp",
  contextLength: 32768,
  architecture: "qwen2",
  quantisation: "Q4_K_M",
  hasVisionProjector: false,
  hasAudioEncoder: null,
  thinkingHint: true,
  toolCallHint: null,
};

describe("capabilityState", () => {
  it("reads a fresh works result as works, whatever the file says", () => {
    expect(capabilityState(entry("works"), false)).toBe("works");
  });

  it("reads a fresh accepted or rejected result as not supported", () => {
    expect(capabilityState(entry("accepted"), true)).toBe("notSupported");
    expect(capabilityState(entry("rejected"), true)).toBe("notSupported");
  });

  it("falls back to the file's guess when the result is stale", () => {
    expect(capabilityState(entry("works", { stale: true }), true)).toBe("likely");
    expect(capabilityState(entry("works", { stale: true }), false)).toBe("notConfirmed");
    expect(capabilityState(entry("works", { stale: true }), null)).toBe("notTested");
  });

  it("uses the file's guess when there is no result", () => {
    expect(capabilityState(undefined, true)).toBe("likely");
    expect(capabilityState(undefined, false)).toBe("notConfirmed");
    expect(capabilityState(undefined, null)).toBe("notTested");
  });
});

describe("profileChips", () => {
  it("lists tools, thinking, vision and audio in that order", () => {
    expect(profileChips(caps, {}).map((chip) => chip.id)).toEqual([
      "tools",
      "thinking",
      "vision",
      "audio",
    ]);
  });

  it("gives each chip its state as text and a tooltip with the meaning", () => {
    const chips = profileChips(caps, { thinking: entry("works") });
    const thinking = chips.find((chip) => chip.id === "thinking");
    expect(thinking?.stateLabel).toBe("Works");
    expect(thinking?.tooltip).toContain("reasons before it answers");
    expect(thinking?.tooltip).toContain("Works: a scan confirmed it");
  });

  it("says the file's guess is unverified", () => {
    const thinking = profileChips(caps, {}).find((chip) => chip.id === "thinking");
    expect(thinking?.state).toBe("likely");
    expect(thinking?.stateLabel).toBe("Likely");
    expect(thinking?.tooltip).toContain("Not verified");
  });

  it("adds the out-of-date note to a stale result's tooltip", () => {
    const chips = profileChips(caps, { thinking: entry("works", { stale: true }) });
    const thinking = chips.find((chip) => chip.id === "thinking");
    expect(thinking?.tooltip).toContain("out of date: scan again");
  });

  it("reads a vision projector from the file as a likely capability", () => {
    const vision = profileChips({ ...caps, hasVisionProjector: true }, {}).find(
      (chip) => chip.id === "vision",
    );
    expect(vision?.state).toBe("likely");
  });
});

describe("profileFactsLine", () => {
  it("joins quantisation, engine, size and scan date", () => {
    const line = profileFactsLine({
      quantisation: "Q4_K_M",
      engine: "llama_cpp",
      sizeOnDisk: "4.0 GB",
      entries: [entry("works")],
    });
    expect(line).toBe(
      `Q4_K_M · llama.cpp · 4.0 GB · scanned ${formatDate(entry("works").probedAt)}`,
    );
  });

  it("says unknown for the parts it does not have, and not scanned without results", () => {
    expect(
      profileFactsLine({ quantisation: null, engine: "qairt", sizeOnDisk: null, entries: [] }),
    ).toBe("Quantisation unknown · QAIRT · Size unknown · not scanned");
  });
});

describe("scanLine", () => {
  it("gives the date of the latest result", () => {
    const day = new Date(2026, 11, 4).getTime();
    const later = day + 3_600_000;
    expect(scanLine([entry("works", { probedAt: day }), entry("works", { probedAt: later })])).toBe(
      `scanned ${formatDate(later)}`,
    );
  });

  it("notes when some results are out of date", () => {
    expect(
      scanLine([entry("works", { stale: true })]).endsWith("(some results are out of date)"),
    ).toBe(true);
  });
});

describe("engineLabel", () => {
  it("names each engine", () => {
    expect(engineLabel("llama_cpp")).toBe("llama.cpp");
    expect(engineLabel("qairt")).toBe("QAIRT");
  });
});

describe("profileContextWindow", () => {
  it("uses the saved window, else the model's default", () => {
    expect(profileContextWindow("llama_cpp", { nctx: 4096 }, 32768)).toBe(4096);
    expect(profileContextWindow("llama_cpp", {}, 32768)).toBe(8192);
    expect(profileContextWindow("llama_cpp", {}, null)).toBeNull();
  });

  it("uses the bundle's own length for QAIRT, ignoring a saved window", () => {
    expect(profileContextWindow("qairt", { nctx: 4096 }, 2048)).toBe(2048);
  });
});

describe("contextLimit", () => {
  it("shows the window of the model's maximum with a fill", () => {
    const figure = contextLimit("llama_cpp", { nctx: 4096 }, 16384);
    expect(figure.text).toBe("4,096 of 16,384 tokens");
    expect(figure.fraction).toBe(0.25);
    expect(figure.note).toBeNull();
  });

  it("notes that the default is in use when no window is saved", () => {
    const figure = contextLimit("llama_cpp", {}, 32768);
    expect(figure.text).toBe("8,192 of 32,768 tokens");
    expect(figure.note).toContain("Default");
  });

  it("says unknown, with no bar, when nothing is known", () => {
    expect(contextLimit("llama_cpp", {}, null)).toEqual({
      text: "Unknown",
      fraction: null,
      note: null,
    });
  });

  it("draws no fill when the model's maximum is unknown", () => {
    const figure = contextLimit("llama_cpp", { nctx: 4096 }, null);
    expect(figure.text).toBe("4,096 tokens");
    expect(figure.fraction).toBeNull();
  });

  it("marks a QAIRT window as fixed by the bundle", () => {
    const figure = contextLimit("qairt", { nctx: 4096 }, 4096);
    expect(figure.fraction).toBe(1);
    expect(figure.note).toBe("Fixed by the QAIRT bundle.");
  });
});

describe("replyLimit", () => {
  it("names the server default and leaves the bar empty when Max tokens is unset", () => {
    const figure = replyLimit(undefined, 4096);
    expect(figure.text).toBe(
      `Server default: ${SERVER_DEFAULT_MAX_TOKENS.toLocaleString("en-US")} tokens`,
    );
    expect(figure.fraction).toBe(0);
  });

  it("fills the bar with the reply length out of the window", () => {
    const figure = replyLimit(1024, 4096);
    expect(figure.text).toBe("1,024 of 4,096 tokens");
    expect(figure.fraction).toBe(0.25);
  });

  it("caps the fill at the full bar", () => {
    expect(replyLimit(8192, 4096).fraction).toBe(1);
  });

  it("draws no bar when the window is unknown", () => {
    expect(replyLimit(1024, null)).toEqual({
      text: "1,024 tokens",
      fraction: null,
      note: "The context window is unknown.",
    });
  });
});

describe("memoryText", () => {
  const stored: StoredRam = { baseBytes: 3 * GB, contextBytes: 1 * GB, approximate: false };

  it("says the figure is not estimated when there is no stored RAM", () => {
    expect(memoryText(undefined, null, 16 * GB).value).toBe("Not estimated");
  });

  it("adds the window's memory to the base, and names the installed total", () => {
    const text = memoryText(stored, 2 * GB, 16 * GB);
    expect(text.value).toBe("5.0 GB");
    expect(text.sub).toBe("Estimate for the load settings · of 16.0 GB installed");
  });

  it("uses the stored context share while the window's memory is read", () => {
    expect(memoryText(stored, null, null).value).toBe("4.0 GB");
  });

  it("marks an approximate figure and says the total is unknown", () => {
    const text = memoryText({ ...stored, approximate: true }, null, null);
    expect(text.value).toBe("about 4.0 GB");
    expect(text.sub).toContain("installed memory unknown");
  });
});
