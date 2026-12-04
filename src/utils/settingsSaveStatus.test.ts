import { describe, expect, it } from "vitest";
import { allModelsStatus, perModelStatus, settingsChanged } from "./settingsSaveStatus";

describe("allModelsStatus", () => {
  it("says all changes are saved when no part differs", () => {
    expect(allModelsStatus([])).toBe("All changes saved");
  });

  it("names the parts that differ", () => {
    expect(allModelsStatus(["Memory", "Conversation compaction"])).toBe(
      "Unsaved: Memory, Conversation compaction",
    );
  });
});

describe("perModelStatus", () => {
  it("names the model when it is saved", () => {
    expect(perModelStatus("llama", false)).toBe("Saved for llama");
  });

  it("adds the unsaved state when the draft differs", () => {
    expect(perModelStatus("llama", true)).toBe("Saved for llama; unsaved changes");
  });
});

describe("settingsChanged", () => {
  it("is false for equal settings, whatever the key order", () => {
    expect(settingsChanged({ a: 1, b: "x" }, { b: "x", a: 1 })).toBe(false);
  });

  it("is true when a value differs", () => {
    expect(settingsChanged({ a: 1 }, { a: 2 })).toBe(true);
  });

  it("treats an undefined key as unset", () => {
    expect(settingsChanged({ a: 1 }, { a: 1, b: undefined })).toBe(false);
  });

  it("is true when a key is set on one side only", () => {
    expect(settingsChanged({ a: 1 }, { a: 1, b: 2 })).toBe(true);
  });
});
