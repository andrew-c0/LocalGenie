import { describe, expect, it } from "vitest";
import { settingCaption } from "./settingCaption";

describe("settingCaption", () => {
  it("returns null when there is nothing to say", () => {
    expect(settingCaption({})).toBeNull();
  });

  it("shows a warning first, as a warning", () => {
    expect(settingCaption({ warning: "Ignored", disabledReason: "Locked", note: "Hint" })).toEqual({
      text: "Ignored",
      warning: true,
    });
  });

  it("shows the disabled reason before a note", () => {
    expect(settingCaption({ disabledReason: "Locked", note: "Hint" })).toEqual({
      text: "Locked",
      warning: false,
    });
  });

  it("shows a note alone", () => {
    expect(settingCaption({ note: "Hint" })).toEqual({ text: "Hint", warning: false });
  });
});
