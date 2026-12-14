import { describe, expect, it } from "vitest";
import { classifyDrop } from "./fileDrop";
import { isSupportedInputPath } from "./imageToImage";

const copy = { tooMany: "One at a time.", unsupported: "Pick a PNG or JPG image." };

describe("classifyDrop", () => {
  it("ignores a drop with no files", () => {
    expect(classifyDrop([], isSupportedInputPath, copy)).toEqual({ kind: "none" });
  });

  it("accepts one PNG or JPG, whatever the extension case", () => {
    expect(classifyDrop(["C:/in/a.PNG"], isSupportedInputPath, copy)).toEqual({
      kind: "accept",
      path: "C:/in/a.PNG",
    });
    expect(classifyDrop(["C:/in/b.jpeg"], isSupportedInputPath, copy).kind).toBe("accept");
  });

  it("refuses a file of another type with the tool's message", () => {
    expect(classifyDrop(["C:/in/a.gif"], isSupportedInputPath, copy)).toEqual({
      kind: "reject",
      message: copy.unsupported,
    });
  });

  it("refuses several files at once", () => {
    expect(classifyDrop(["C:/in/a.png", "C:/in/b.png"], isSupportedInputPath, copy)).toEqual({
      kind: "reject",
      message: copy.tooMany,
    });
  });
});
