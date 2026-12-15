import { describe, expect, it } from "vitest";
import type { ModelInfo } from "../types";
import {
  baseNameOf,
  emptyPickerText,
  groupPickerModels,
  isModelLoaded,
  pickerActionsOf,
  selectedModelOf,
} from "./modelPicker";

function model(name: string): ModelInfo {
  return { name, size: "2.0 GB", source: "hf", precisions: ["W4A16"] };
}

const alpha = model("org/alpha");
const beta = model("org/beta:W4A16");
const gamma = model("other/gamma");
const ALL = [alpha, beta, gamma];

describe("baseNameOf", () => {
  it("keeps the last path segment", () => {
    expect(baseNameOf("org/model")).toBe("model");
    expect(baseNameOf("model")).toBe("model");
  });
});

describe("isModelLoaded", () => {
  it("matches the server's short name, ignoring a precision suffix", () => {
    expect(isModelLoaded(beta, ["beta"])).toBe(true);
    expect(isModelLoaded(beta, ["org/beta:W4A16"])).toBe(true);
    expect(isModelLoaded(alpha, ["beta"])).toBe(false);
  });
});

describe("groupPickerModels", () => {
  it("splits the models into loaded and installed", () => {
    const groups = groupPickerModels(ALL, ["alpha"], "");
    expect(groups.loaded).toEqual([alpha]);
    expect(groups.installed).toEqual([beta, gamma]);
  });

  it("filters by the base name, ignoring case and surrounding spaces", () => {
    expect(groupPickerModels(ALL, [], "  GAM ").installed).toEqual([gamma]);
    expect(groupPickerModels(ALL, [], "BET").installed).toEqual([beta]);
    // The owner is not part of the base name, so it does not match.
    expect(groupPickerModels(ALL, [], "org").installed).toEqual([]);
  });

  it("returns empty groups when nothing matches", () => {
    expect(groupPickerModels(ALL, [], "zzz")).toEqual({ loaded: [], installed: [] });
  });
});

describe("selectedModelOf", () => {
  it("returns null without models", () => {
    expect(
      selectedModelOf({ models: [], pickedName: null, activeName: null, loadedNames: [] }),
    ).toBeNull();
  });

  it("prefers a pick", () => {
    expect(
      selectedModelOf({
        models: ALL,
        pickedName: gamma.name,
        activeName: "alpha",
        loadedNames: ["alpha"],
      }),
    ).toBe(gamma);
  });

  it("falls back to the active model, compared by base name", () => {
    expect(
      selectedModelOf({ models: ALL, pickedName: null, activeName: "beta", loadedNames: [] }),
    ).toBe(beta);
  });

  it("falls back to the first loaded model, then the first model", () => {
    expect(
      selectedModelOf({ models: ALL, pickedName: null, activeName: null, loadedNames: ["gamma"] }),
    ).toBe(gamma);
    expect(
      selectedModelOf({ models: ALL, pickedName: null, activeName: null, loadedNames: [] }),
    ).toBe(alpha);
  });

  it("ignores a pick that is no longer in the list", () => {
    expect(
      selectedModelOf({
        models: ALL,
        pickedName: "org/removed",
        activeName: null,
        loadedNames: [],
      }),
    ).toBe(alpha);
  });
});

describe("pickerActionsOf", () => {
  it("offers Load model for an unloaded selection", () => {
    expect(
      pickerActionsOf({
        selected: { loaded: false },
        loadedCompute: null,
        compute: "npu",
        anyLoaded: false,
      }),
    ).toEqual([{ id: "load", label: "Load model", appearance: "primary" }]);
  });

  it("adds Unload beside Load model when another model is loaded", () => {
    const actions = pickerActionsOf({
      selected: { loaded: false },
      loadedCompute: "npu",
      compute: "npu",
      anyLoaded: true,
    });
    expect(actions.map((a) => a.id)).toEqual(["load", "unload"]);
    expect(actions[1].appearance).toBe("secondary");
  });

  it("offers Unload as the primary action for a loaded selection on the chosen compute", () => {
    expect(
      pickerActionsOf({
        selected: { loaded: true },
        loadedCompute: "gpu",
        compute: "gpu",
        anyLoaded: true,
      }),
    ).toEqual([{ id: "unload", label: "Unload", appearance: "primary" }]);
  });

  it("offers Reload on the chosen compute above Unload when it differs from the loaded one", () => {
    expect(
      pickerActionsOf({
        selected: { loaded: true },
        loadedCompute: "npu",
        compute: "cpu",
        anyLoaded: true,
      }),
    ).toEqual([
      { id: "reload", label: "Reload on CPU", appearance: "primary" },
      { id: "unload", label: "Unload", appearance: "secondary" },
    ]);
  });

  it("does not offer a reload when the loaded compute is unknown", () => {
    const actions = pickerActionsOf({
      selected: { loaded: true },
      loadedCompute: null,
      compute: "cpu",
      anyLoaded: true,
    });
    expect(actions.map((a) => a.id)).toEqual(["unload"]);
  });

  it("offers only Unload with nothing selected, and nothing when no model is loaded", () => {
    expect(
      pickerActionsOf({ selected: null, loadedCompute: null, compute: "npu", anyLoaded: true }),
    ).toEqual([{ id: "unload", label: "Unload", appearance: "primary" }]);
    expect(
      pickerActionsOf({ selected: null, loadedCompute: null, compute: "npu", anyLoaded: false }),
    ).toEqual([]);
  });
});

describe("emptyPickerText", () => {
  it("names the query when nothing matches it", () => {
    expect(emptyPickerText("qwen", false)).toBe('No models match "qwen".');
  });

  it("says no models are installed, unless the CLI lock already says why", () => {
    expect(emptyPickerText("", false)).toBe("No models installed yet.");
    expect(emptyPickerText("", true)).toBeNull();
  });
});
