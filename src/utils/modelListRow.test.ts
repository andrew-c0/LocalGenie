import { describe, expect, it } from "vitest";
import type { DbDownloadedModel } from "../services/database";
import type { ModelInfo } from "../types";
import {
  aihubRowData,
  hubRowData,
  isLoadedModel,
  isSameInstalledName,
  localRowData,
  modelStates,
  playgroundRowData,
  stateToneOf,
} from "./modelListRow";
import type { CatalogModelRow } from "./playgroundModelsCatalog";

const MEMORY = { totalBytes: 32 * 1024 ** 3, availableBytes: 20 * 1024 ** 3 };

describe("modelStates", () => {
  it("lists the states that apply, in display order", () => {
    const states = modelStates({
      installed: true,
      loaded: true,
      downloading: true,
      gated: true,
      ram: { label: "Fits", level: "fits" },
    });
    expect(states.map((s) => s.kind)).toEqual([
      "loaded",
      "downloading",
      "installed",
      "gated",
      "ramFit",
    ]);
  });

  it("is empty when no flag is on", () => {
    expect(modelStates({ installed: false, gated: false, ram: null })).toEqual([]);
  });

  it("keeps the RAM level so the icon can show it", () => {
    const [ram] = modelStates({ ram: { label: "May not fit", level: "no" } });
    expect(ram).toEqual({ kind: "ramFit", label: "May not fit", level: "no" });
  });
});

describe("stateToneOf", () => {
  it("colours each kind of state", () => {
    expect(stateToneOf({ kind: "loaded", label: "" })).toBe("green");
    expect(stateToneOf({ kind: "installed", label: "" })).toBe("blue");
    expect(stateToneOf({ kind: "downloading", label: "" })).toBe("blue");
    expect(stateToneOf({ kind: "gated", label: "" })).toBe("amber");
    expect(stateToneOf({ kind: "device", label: "" })).toBe("green");
  });

  it("colours the RAM fit by its level, and neutral without one", () => {
    expect(stateToneOf({ kind: "ramFit", label: "", level: "fits" })).toBe("green");
    expect(stateToneOf({ kind: "ramFit", label: "", level: "tight" })).toBe("amber");
    expect(stateToneOf({ kind: "ramFit", label: "", level: "no" })).toBe("red");
    expect(stateToneOf({ kind: "ramFit", label: "" })).toBe("neutral");
  });
});

describe("isSameInstalledName and isLoadedModel", () => {
  it("matches the same id, or one with a precision suffix", () => {
    expect(isSameInstalledName("org/repo", "org/repo")).toBe(true);
    expect(isSameInstalledName("org/repo:Q4_K_M", "org/repo")).toBe(true);
    expect(isSameInstalledName("org/repo", "org/repo:Q4_K_M")).toBe(true);
  });

  it("does not match a different repo that shares a prefix", () => {
    expect(isSameInstalledName("org/repo-2", "org/repo")).toBe(false);
  });

  it("finds a model in the server's loaded list", () => {
    expect(isLoadedModel(["org/repo:Q4_K_M"], "org/repo")).toBe(true);
    expect(isLoadedModel(["other/model"], "org/repo")).toBe(false);
    expect(isLoadedModel([], "org/repo")).toBe(false);
  });
});

describe("hubRowData", () => {
  const model = {
    id: "org/tiny-chat",
    tags: ["text-generation", "gguf"],
    gated: false,
    downloads: 1,
    likes: 2,
    pipeline_tag: "text-generation",
  } as unknown as Parameters<typeof hubRowData>[0];

  it("names the repo and carries the flags it was given", () => {
    const row = hubRowData(model, null, { downloading: true, installed: true });
    expect(row.name).toBe("org/tiny-chat");
    expect(row.states.map((s) => s.kind)).toEqual(["downloading", "installed"]);
  });

  it("adds the gated state only for a gated repo", () => {
    const gated = { ...model, gated: "auto" } as unknown as typeof model;
    expect(hubRowData(gated, null).states.map((s) => s.kind)).toContain("gated");
    expect(hubRowData(model, null).states.map((s) => s.kind)).not.toContain("gated");
  });
});

describe("localRowData", () => {
  const model: ModelInfo = {
    name: "org/chat:Q4_K_M",
    size: "4.1 GiB",
    source: "hf",
    precisions: ["Q4_K_M"],
  };

  it("shows the disk size and the precision as facts", () => {
    const row = localRowData(model, undefined, [], {});
    expect(row.facts).toBe("Q4_K_M · 4.1 GiB");
  });

  it("leaves the disk size out when the backend gives none", () => {
    const row = localRowData({ ...model, size: "—" }, undefined, []);
    expect(row.facts).toBe("Q4_K_M");
  });

  it("uses the stored precision and RAM figure when the row has them", () => {
    const stored = {
      name: model.name,
      precision: "Q8_0",
      context_size: null,
      param_count: null,
      repo_url: null,
      model_card: null,
      facets: null,
      base_ram_bytes: 2 * 1024 ** 3,
      context_ram_bytes: 0,
      ram_approximate: false,
    } as DbDownloadedModel;
    const row = localRowData(model, stored, [], { loaded: true });
    expect(row.facts).toContain("Q8_0");
    expect(row.states.map((s) => s.kind)).toEqual(["loaded", "ramFit"]);
    expect(row.states[1].level).toBeUndefined();
  });
});

describe("aihubRowData", () => {
  it("has no download state, only the RAM fit when the memory is known", () => {
    const entry = {
      id: "ai-hub-models/model-a",
      displayName: "Model A",
      useCase: null,
      chipsets: [],
      domain: "text",
      summary: { modelSizeBytes: 1024 ** 3, quantization: "w4a16" },
    } as unknown as Parameters<typeof aihubRowData>[0];
    const row = aihubRowData(entry, MEMORY);
    expect(row.name).toBe("Model A");
    expect(row.facts).toBe("w4a16");
    expect(row.states.map((s) => s.kind)).toEqual(["ramFit"]);
    expect(aihubRowData(entry, null).states).toEqual([]);
  });
});

describe("playgroundRowData", () => {
  const catalogRow: CatalogModelRow = {
    id: "tts-a",
    name: "Voice A",
    group: "tts",
    catalog: "speech",
    hubRepo: null,
    releaseAsset: null,
    upscaleFile: null,
    description: "A voice",
    installed: true,
    sizeLabel: "120 MB",
    license: "MIT",
    licenseUrl: "",
    languagesLabel: "English, French",
    bestFor: "",
  };

  it("joins the size, languages and licence, and marks an installed model", () => {
    const row = playgroundRowData(catalogRow);
    expect(row.facts).toBe("120 MB · English, French · MIT");
    expect(row.states.map((s) => s.kind)).toEqual(["installed"]);
  });

  it("shows downloading for a model whose download runs", () => {
    const row = playgroundRowData({ ...catalogRow, installed: false }, { downloading: true });
    expect(row.states.map((s) => s.kind)).toEqual(["downloading"]);
  });
});
