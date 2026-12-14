import { describe, expect, it } from "vitest";
import { showSetupStepsOf } from "./overviewSetup";

describe("showSetupStepsOf", () => {
  it("shows the steps when every read is done, nothing is installed and nothing is shown", () => {
    expect(showSetupStepsOf({ ready: true, installedCount: 0, shownCount: 0 })).toBe(true);
  });

  it("hides them while a read runs or failed", () => {
    expect(showSetupStepsOf({ ready: false, installedCount: 0, shownCount: 0 })).toBe(false);
  });

  it("hides them once a model is installed or anything is shown", () => {
    expect(showSetupStepsOf({ ready: true, installedCount: 1, shownCount: 0 })).toBe(false);
    expect(showSetupStepsOf({ ready: true, installedCount: 0, shownCount: 2 })).toBe(false);
  });
});
