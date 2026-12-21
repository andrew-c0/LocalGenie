import { describe, expect, it } from "vitest";
import {
  currentStartupStep,
  initialStartupSteps,
  markStepDone,
  markStepFailed,
  markStepRunning,
  STARTUP_STEP_WORDING,
  startupStepText,
} from "./startupSteps";

describe("startup step transitions", () => {
  it("starts every step pending", () => {
    const steps = initialStartupSteps();
    expect(Object.values(steps).every((step) => step.status === "pending")).toBe(true);
  });

  it("moves one step through running, done", () => {
    const running = markStepRunning(initialStartupSteps(), "models");
    expect(running.models).toEqual({ status: "running", error: null });
    expect(markStepDone(running, "models").models).toEqual({ status: "done", error: null });
  });

  it("keeps the error text of a failed step and clears it when the step runs again", () => {
    const failed = markStepFailed(initialStartupSteps(), "setup", "database is locked");
    expect(failed.setup).toEqual({ status: "failed", error: "database is locked" });
    expect(markStepRunning(failed, "setup").setup).toEqual({ status: "running", error: null });
  });

  it("does not change the other steps", () => {
    const steps = markStepDone(initialStartupSteps(), "setup");
    expect(steps.conversations.status).toBe("pending");
  });
});

describe("currentStartupStep", () => {
  it("is null while nothing runs or failed", () => {
    expect(currentStartupStep(initialStartupSteps())).toBeNull();
    expect(currentStartupStep(markStepDone(initialStartupSteps(), "setup"))).toBeNull();
  });

  it("shows the running step", () => {
    const steps = markStepRunning(initialStartupSteps(), "setup");
    expect(currentStartupStep(steps)).toEqual({ id: "setup", status: "running", error: null });
  });

  it("prefers a failed step over a running one, so its error is not hidden", () => {
    let steps = markStepFailed(initialStartupSteps(), "conversations", "read failed");
    steps = markStepRunning(steps, "setup");
    expect(currentStartupStep(steps)).toEqual({
      id: "conversations",
      status: "failed",
      error: "read failed",
    });
  });

  it("picks the first step in order when several run", () => {
    let steps = markStepRunning(initialStartupSteps(), "server");
    steps = markStepRunning(steps, "conversations");
    expect(currentStartupStep(steps)?.id).toBe("conversations");
  });
});

describe("startupStepText", () => {
  it("uses the running wording while a step runs and the failure wording when it failed", () => {
    expect(startupStepText({ id: "models", status: "running", error: null })).toBe(
      STARTUP_STEP_WORDING.models.running,
    );
    expect(startupStepText({ id: "models", status: "failed", error: "x" })).toBe(
      STARTUP_STEP_WORDING.models.failed,
    );
  });

  it("names every step in plain words", () => {
    expect(STARTUP_STEP_WORDING.setup.running).toBe("Checking the first-run setup…");
    expect(STARTUP_STEP_WORDING.conversations.running).toBe("Reading conversations…");
    expect(STARTUP_STEP_WORDING.models.running).toBe("Finding installed models…");
    expect(STARTUP_STEP_WORDING.server.running).toBe("Checking the GenieX server…");
  });
});
