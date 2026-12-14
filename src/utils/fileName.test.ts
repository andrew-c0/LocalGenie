import { describe, expect, it } from "vitest";
import { splitFileName } from "./fileName";

describe("splitFileName", () => {
  it("keeps the extension with its dot and the stem before it", () => {
    expect(splitFileName("elevate-your-design.jpg")).toEqual({
      stem: "elevate-your-design",
      extension: ".jpg",
    });
  });

  it("cuts only at the last dot", () => {
    expect(splitFileName("photo.final.png")).toEqual({ stem: "photo.final", extension: ".png" });
    expect(splitFileName("archive.tar.gz")).toEqual({ stem: "archive.tar", extension: ".gz" });
  });

  it("has no extension when there is no dot", () => {
    expect(splitFileName("README")).toEqual({ stem: "README", extension: "" });
  });

  it("does not treat a leading dot as an extension", () => {
    expect(splitFileName(".gitignore")).toEqual({ stem: ".gitignore", extension: "" });
  });

  it("does not treat a trailing dot as an extension", () => {
    expect(splitFileName("notes.")).toEqual({ stem: "notes.", extension: "" });
  });
});
