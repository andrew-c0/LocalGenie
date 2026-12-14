import { describe, expect, it } from "vitest";
import { settingsButtons } from "./settingsButtons";

describe("settingsButtons", () => {
  it("offers Scan capabilities when the selected model is the loaded one", () => {
    const buttons = settingsButtons({
      loadedModel: "Qwen3.5-0.8B-GGUF",
      selectedModel: "Qwen3.5-0.8B-GGUF",
      scanning: false,
    });
    expect(buttons).toEqual([
      { action: "scan", label: "Scan capabilities", appearance: "secondary" },
    ]);
  });

  it("matches the loaded model by base name, ignoring the precision", () => {
    const buttons = settingsButtons({
      loadedModel: "Qwen3.5-0.8B-GGUF:Q8_K_XL",
      selectedModel: "Qwen3.5-0.8B-GGUF",
      scanning: false,
    });
    expect(buttons.map((b) => b.action)).toEqual(["scan"]);
  });

  it("offers Reload & Scan when a different model is loaded", () => {
    const buttons = settingsButtons({
      loadedModel: "gemma-4-E4B-it-GGUF",
      selectedModel: "Qwen3.5-0.8B-GGUF",
      scanning: false,
    });
    expect(buttons.map((b) => b.action)).toEqual(["reloadAndScan"]);
    expect(buttons.map((b) => b.label)).toEqual(["Reload & Scan"]);
  });

  it("offers Reload & Scan when nothing is loaded", () => {
    const buttons = settingsButtons({
      loadedModel: null,
      selectedModel: "Qwen3.5-0.8B-GGUF",
      scanning: false,
    });
    expect(buttons.map((b) => b.action)).toEqual(["reloadAndScan"]);
  });

  it("never offers a save action", () => {
    const states = [
      { loadedModel: "Qwen3.5-0.8B-GGUF", selectedModel: "Qwen3.5-0.8B-GGUF" },
      { loadedModel: "gemma-4-E4B-it-GGUF", selectedModel: "Qwen3.5-0.8B-GGUF" },
      { loadedModel: null, selectedModel: "Qwen3.5-0.8B-GGUF" },
    ];
    for (const state of states) {
      const actions = settingsButtons({ ...state, scanning: false }).map((b) => b.action);
      expect(actions.some((action) => action.startsWith("save"))).toBe(false);
    }
  });

  it("replaces the buttons with Cancel scan while a scan runs, whatever is loaded", () => {
    const states = [
      { loadedModel: "Qwen3.5-0.8B-GGUF", selectedModel: "Qwen3.5-0.8B-GGUF" },
      { loadedModel: "gemma-4-E4B-it-GGUF", selectedModel: "Qwen3.5-0.8B-GGUF" },
      { loadedModel: null, selectedModel: "Qwen3.5-0.8B-GGUF" },
    ];
    for (const state of states) {
      expect(settingsButtons({ ...state, scanning: true })).toEqual([
        { action: "cancelScan", label: "Cancel scan", appearance: "secondary" },
      ]);
    }
  });
});
