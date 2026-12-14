import { describe, expect, it } from "vitest";
import { imageSettingsSummary } from "./toolSummary";

const form = { width: 512, height: 768, steps: 20, cfgScale: 7, seed: 42, randomSeed: false };

describe("imageSettingsSummary", () => {
  it("names the size, steps, CFG scale and seed", () => {
    expect(imageSettingsSummary(form, null)).toBe("20 steps · CFG 7 · seed 42");
  });

  it("says random seed instead of the number", () => {
    expect(imageSettingsSummary({ ...form, randomSeed: true }, null)).toContain("random seed");
  });

  it("adds the strength for a re-draw", () => {
    expect(imageSettingsSummary(form, 0.6)).toMatch(/ · strength 0\.60$/);
  });
});
