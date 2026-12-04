import { describe, expect, it } from "vitest";
import {
  canContinueSetupStep,
  nextSetupPath,
  previousSetupPath,
  SETUP_START_PATH,
  SETUP_STEPS,
  setupStepIndexOf,
} from "./setupSteps";

describe("setupStepIndexOf", () => {
  it("finds each step by its path", () => {
    expect(setupStepIndexOf("/setup/welcome")).toBe(0);
    expect(setupStepIndexOf("/setup/runtime")).toBe(1);
    expect(setupStepIndexOf("/setup/model")).toBe(2);
  });

  it("returns -1 for a path that is not a step", () => {
    expect(setupStepIndexOf("/setup")).toBe(-1);
    expect(setupStepIndexOf("/")).toBe(-1);
  });
});

describe("step navigation", () => {
  it("has no previous step on the first one and no next step on the last", () => {
    expect(previousSetupPath(0)).toBeNull();
    expect(nextSetupPath(SETUP_STEPS.length - 1)).toBeNull();
  });

  it("moves back and forward one step at a time", () => {
    expect(nextSetupPath(0)).toBe("/setup/runtime");
    expect(nextSetupPath(1)).toBe("/setup/model");
    expect(previousSetupPath(2)).toBe("/setup/runtime");
    expect(previousSetupPath(1)).toBe("/setup/welcome");
  });

  it("gives no next step for an unknown index", () => {
    expect(nextSetupPath(-1)).toBeNull();
  });

  it("starts at the welcome step", () => {
    expect(SETUP_START_PATH).toBe("/setup/welcome");
  });
});

describe("canContinueSetupStep", () => {
  it("lets the welcome and model steps go on without GenieX", () => {
    expect(canContinueSetupStep(0, false)).toBe(true);
    expect(canContinueSetupStep(2, false)).toBe(true);
  });

  it("holds the engines step until the chat engine is installed", () => {
    expect(canContinueSetupStep(1, false)).toBe(false);
    expect(canContinueSetupStep(1, true)).toBe(true);
  });

  it("does not continue from an unknown step", () => {
    expect(canContinueSetupStep(7, true)).toBe(false);
  });
});
