import { describe, expect, it } from "vitest";
import { imagePhaseText, samplingPhaseText, timeLeftText } from "./appToolPhase";

describe("imagePhaseText", () => {
  it("names the stages that are not sampling by their name", () => {
    const base = { step: 0, steps: 8, secondsPerStep: null };
    expect(imagePhaseText({ ...base, phase: "loading" })).toBe("Loading image model");
    expect(imagePhaseText({ ...base, phase: "encoding" })).toBe("Preparing the prompt");
    expect(imagePhaseText({ ...base, phase: "decoding" })).toBe("Decoding the picture");
    expect(imagePhaseText({ ...base, phase: "saving" })).toBe("Saving the picture");
  });

  it("reads the first step as the one it works on before any step is done", () => {
    expect(imagePhaseText({ phase: "sampling", step: 0, steps: 8, secondsPerStep: null })).toBe(
      "Working on step 1 of 8",
    );
  });

  it("reads the steps done, without an estimate until a step has been timed", () => {
    expect(imagePhaseText({ phase: "sampling", step: 3, steps: 8, secondsPerStep: null })).toBe(
      "Step 3 of 8 done",
    );
  });

  it("adds the time left once a step has been timed", () => {
    // Five steps left at 48 seconds each: 240 seconds, about 4 minutes.
    expect(imagePhaseText({ phase: "sampling", step: 3, steps: 8, secondsPerStep: 48 })).toBe(
      "Step 3 of 8 · about 4 min left",
    );
  });
});

describe("samplingPhaseText", () => {
  it("reads the last step as done, with no time left", () => {
    expect(samplingPhaseText(8, 8, 30)).toBe("Step 8 of 8 done");
  });
});

describe("timeLeftText", () => {
  it("says less than a minute under sixty seconds", () => {
    expect(timeLeftText(40)).toBe("less than a minute left");
  });

  it("rounds to whole minutes from sixty seconds", () => {
    expect(timeLeftText(60)).toBe("about 1 min left");
    expect(timeLeftText(239)).toBe("about 4 min left");
  });
});
