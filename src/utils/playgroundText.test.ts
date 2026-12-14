import { describe, expect, it } from "vitest";
import { JOB_RUNNING_REASON, resultActionReason } from "./playgroundText";

describe("resultActionReason", () => {
  it("is null when a result exists and no job runs", () => {
    expect(resultActionReason(false, true, "Nothing yet.")).toBeNull();
  });

  it("says a job is running before it says there is no result", () => {
    expect(resultActionReason(true, false, "Nothing yet.")).toBe(JOB_RUNNING_REASON);
  });

  it("says there is no result yet when none exists", () => {
    expect(resultActionReason(false, false, "Nothing yet.")).toBe("Nothing yet.");
  });
});
