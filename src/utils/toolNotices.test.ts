import { describe, expect, it } from "vitest";
import { buildToolNotices, type ToolNoticeSource } from "./toolNotices";

const empty: ToolNoticeSource = {
  runtimeMissing: null,
  runtimeError: null,
  pickModel: null,
  warnings: [],
  errors: [],
};

describe("buildToolNotices", () => {
  it("is empty when nothing needs saying", () => {
    expect(buildToolNotices(empty)).toEqual([]);
  });

  it("puts a missing runtime first, with the button to Runtimes", () => {
    const notices = buildToolNotices({
      ...empty,
      runtimeMissing: "Install the runtime.",
      errors: ["The picture is broken."],
    });
    expect(notices[0]).toEqual({
      intent: "warning",
      message: "Install the runtime.",
      action: "open-runtimes",
    });
    expect(notices[1]).toEqual({
      intent: "error",
      message: "The picture is broken.",
      action: null,
    });
  });

  it("orders errors, then warnings, then the pick-a-model hint", () => {
    const notices = buildToolNotices({
      ...empty,
      pickModel: "Pick a model.",
      warnings: ["Too large."],
      errors: ["Picker failed."],
    });
    expect(notices.map((notice) => notice.intent)).toEqual(["error", "warning", "info"]);
    expect(notices.map((notice) => notice.message)).toEqual([
      "Picker failed.",
      "Too large.",
      "Pick a model.",
    ]);
  });

  it("skips null and empty entries", () => {
    const notices = buildToolNotices({
      ...empty,
      runtimeError: "",
      warnings: [null, "Only this one."],
      errors: [null],
    });
    expect(notices).toEqual([{ intent: "warning", message: "Only this one.", action: null }]);
  });
});
