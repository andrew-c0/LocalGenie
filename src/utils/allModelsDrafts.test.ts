import { describe, expect, it } from "vitest";
import { canSaveDrafts, joinLabels, saveOutcome } from "./allModelsDrafts";

describe("canSaveDrafts", () => {
  it("is false when nothing changed", () => {
    expect(canSaveDrafts([{ dirty: false, problem: null }], false)).toBe(false);
  });

  it("is true when a changed part is valid", () => {
    expect(
      canSaveDrafts(
        [
          { dirty: false, problem: null },
          { dirty: true, problem: null },
        ],
        false,
      ),
    ).toBe(true);
  });

  it("is false when a changed part has a problem, even if another is valid", () => {
    expect(
      canSaveDrafts(
        [
          { dirty: true, problem: null },
          { dirty: true, problem: "Out of range" },
        ],
        false,
      ),
    ).toBe(false);
  });

  it("ignores a problem in a part that did not change", () => {
    expect(
      canSaveDrafts(
        [
          { dirty: true, problem: null },
          { dirty: false, problem: "x" },
        ],
        false,
      ),
    ).toBe(true);
  });

  it("is false while a save runs", () => {
    expect(canSaveDrafts([{ dirty: true, problem: null }], true)).toBe(false);
  });
});

describe("joinLabels", () => {
  it("joins one, two and three labels", () => {
    expect(joinLabels(["Memory"])).toBe("Memory");
    expect(joinLabels(["Memory", "Dispatch sampling"])).toBe("Memory and Dispatch sampling");
    expect(joinLabels(["Memory", "Conversation compaction", "Dispatch sampling"])).toBe(
      "Memory, Conversation compaction and Dispatch sampling",
    );
  });
});

describe("saveOutcome", () => {
  it("names what was saved when nothing failed", () => {
    expect(saveOutcome(["Memory"], [])).toEqual({ kind: "success", title: "Saved Memory" });
  });

  it("names the failed parts and keeps each reason", () => {
    expect(saveOutcome(["Memory"], [{ label: "Dispatch sampling", message: "disk full" }])).toEqual(
      {
        kind: "error",
        title: "Could not save Dispatch sampling",
        body: "Dispatch sampling: disk full",
      },
    );
  });
});
