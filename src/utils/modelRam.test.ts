import { describe, expect, it } from "vitest";
import type { ModelInfo } from "../types";
import {
  estimatedRamLabel,
  type RamSnapshot,
  type StoredRam,
  selectedRamOf,
  storedRamLabel,
  storedRamOfRow,
} from "./modelRam";

const GB = 1_073_741_824;

function stored(overrides: Partial<StoredRam> = {}): StoredRam {
  return { baseBytes: 3 * GB, contextBytes: 1 * GB, approximate: false, ...overrides };
}

const model: ModelInfo = {
  name: "org/model",
  size: "4.0 GB",
  source: "hf",
  precisions: ["W4A16"],
};

// 16 GB total, 10% kept free (1.6 GB).
function snapshot(
  availableBytes: number,
  ram: Record<string, StoredRam> = { [model.name]: stored() },
): RamSnapshot {
  return {
    memory: { totalBytes: 16 * GB, availableBytes },
    headroomPercent: 10,
    ramByModel: ram,
  };
}

describe("selectedRamOf", () => {
  it("is null without a snapshot, stored RAM for the model, or a total memory", () => {
    expect(selectedRamOf(null, model, false)).toBeNull();
    expect(selectedRamOf(snapshot(10 * GB, {}), model, false)).toBeNull();
    const noTotal = { ...snapshot(10 * GB), memory: { totalBytes: 0, availableBytes: 0 } };
    expect(selectedRamOf(noTotal, model, false)).toBeNull();
  });

  it("says needed, with a tilde when the figure is measured", () => {
    const ram = selectedRamOf(snapshot(10 * GB), model, false);
    expect(ram?.heading).toBe("needed");
    expect(ram?.needLabel).toBe("~4.00 GB");
  });

  it("says about when the figure is approximate", () => {
    const ram = { [model.name]: stored({ approximate: true }) };
    expect(selectedRamOf(snapshot(10 * GB, ram), model, false)?.needLabel).toBe("about 4.00 GB");
  });

  it("finds the model by its settings key, ignoring a precision suffix", () => {
    const withSuffix: ModelInfo = { ...model, name: "org/model:W4A16" };
    expect(selectedRamOf(snapshot(10 * GB), withSuffix, false)?.needLabel).toBe("~4.00 GB");
  });

  it("states what stays free when the load keeps the headroom", () => {
    // 10 GB free minus 4 GB leaves 6 GB, more than 1.6 GB kept free.
    const ram = selectedRamOf(snapshot(10 * GB), model, false);
    expect(ram?.tone).toBe("ok");
    expect(ram?.status).toBe("Fits: 6.00 GB stays free");
  });

  it("warns with the need, the free RAM and the kept-free RAM when it does not fit", () => {
    // 5 GB free minus 4 GB leaves 1 GB, less than the 1.6 GB kept free.
    const ram = selectedRamOf(snapshot(5 * GB), model, false);
    expect(ram?.tone).toBe("warning");
    expect(ram?.status).toBe("Needs ~4.00 GB, 5.00 GB free, 1.60 GB kept free");
  });

  it("does not check a model that is already loaded, and shows the free RAM", () => {
    const ram = selectedRamOf(snapshot(5 * GB), model, true);
    expect(ram?.heading).toBe("in use");
    expect(ram?.tone).toBe("ok");
    expect(ram?.status).toBe("5.00 GB free");
  });

  it("measures the bar: the used share, and the model's share only when it is not loaded", () => {
    // 16 GB total, 10 GB free: 6 GB used (37.5%). The model needs 4 GB (25%).
    const notLoaded = selectedRamOf(snapshot(10 * GB), model, false);
    expect(notLoaded?.usedPercent).toBeCloseTo(37.5);
    expect(notLoaded?.modelPercent).toBeCloseTo(25);

    const loaded = selectedRamOf(snapshot(10 * GB), model, true);
    expect(loaded?.modelPercent).toBe(0);
  });

  it("keeps the model's share inside the bar when the model is bigger than the free RAM", () => {
    // 16 GB total, 2 GB free: 14 GB used (87.5%), so only 12.5% is left for the 4 GB model.
    const ram = selectedRamOf(snapshot(2 * GB), model, false);
    expect(ram?.usedPercent).toBeCloseTo(87.5);
    expect(ram?.modelPercent).toBeCloseTo(12.5);
  });
});

describe("estimatedRamLabel", () => {
  it("is null when the model has no stored figure", () => {
    expect(estimatedRamLabel(undefined, 1 * GB)).toBeNull();
  });

  it("adds the live KV bytes for the window to the stored base", () => {
    expect(estimatedRamLabel(stored(), 2 * GB)).toBe("Estimated RAM: ~5.00 GB");
  });

  it("falls back to the stored context share while the live figure is unknown", () => {
    expect(estimatedRamLabel(stored(), null)).toBe("Estimated RAM: ~4.00 GB");
  });

  it("says about when the stored figure is approximate", () => {
    expect(estimatedRamLabel(stored({ approximate: true }), 1 * GB)).toBe(
      "Estimated RAM: about 4.00 GB",
    );
  });
});

describe("storedRamLabel", () => {
  it("shows the base plus the context share, with a tilde when measured", () => {
    expect(storedRamLabel(stored())).toBe("RAM ~4.00 GB");
  });

  it("says about when the figure is approximate", () => {
    expect(storedRamLabel(stored({ approximate: true }))).toBe("RAM about 4.00 GB");
  });
});

describe("storedRamOfRow", () => {
  const row = { base_ram_bytes: 3 * GB, context_ram_bytes: 1 * GB, ram_approximate: true };

  it("reads the stored figures of a row", () => {
    expect(storedRamOfRow(row)).toEqual({
      baseBytes: 3 * GB,
      contextBytes: 1 * GB,
      approximate: true,
    });
  });

  it("is null until the base figure is computed", () => {
    expect(storedRamOfRow({ ...row, base_ram_bytes: null })).toBeNull();
  });

  it("treats a missing context share as zero and a missing flag as measured", () => {
    expect(
      storedRamOfRow({ base_ram_bytes: 2 * GB, context_ram_bytes: null, ram_approximate: null }),
    ).toEqual({ baseBytes: 2 * GB, contextBytes: 0, approximate: false });
  });
});
