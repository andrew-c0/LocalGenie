import { describe, expect, it } from "vitest";
import { SETTINGS_SCOPE_OPTIONS, scopeDescription } from "./settingsScope";

describe("SETTINGS_SCOPE_OPTIONS", () => {
  it("offers All models first, then Per model, then Dispatch", () => {
    expect(SETTINGS_SCOPE_OPTIONS.map(([, label]) => label)).toEqual([
      "All models",
      "Per model",
      "Dispatch",
    ]);
  });

  it("gives each tab its own scope value", () => {
    expect(SETTINGS_SCOPE_OPTIONS.map(([scope]) => scope)).toEqual(["all", "perModel", "dispatch"]);
  });
});

describe("scopeDescription", () => {
  it("says the all-models view applies whatever model is loaded", () => {
    expect(scopeDescription("all")).toContain("whatever model is loaded");
  });

  it("says the per-model view is saved for each model", () => {
    expect(scopeDescription("perModel")).toContain("Each model keeps its own settings");
  });

  it("says the Dispatch view applies to every Dispatch conversation", () => {
    expect(scopeDescription("dispatch")).toBe(
      "These apply to every Dispatch conversation, whatever model is loaded.",
    );
  });
});
