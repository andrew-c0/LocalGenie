import { describe, expect, it } from "vitest";
import { writePreview, writePreviewText, writeSizeText } from "./toolWritePreview";

const args = (path: unknown, content: unknown) => JSON.stringify({ path, content });

describe("writePreview", () => {
  it("reads the path, the characters and the lines of the content", () => {
    const preview = writePreview(args("C:\notesa.txt", "one\ntwo\nthree"));
    expect(preview).toEqual({
      path: "C:\notesa.txt",
      characters: 13,
      lines: 3,
      previewLines: ["one", "two", "three"],
      hiddenLines: 0,
    });
  });

  it("counts characters, not UTF-16 units", () => {
    expect(writePreview(args("a.txt", "é😀"))?.characters).toBe(2);
  });

  it("shows only the first lines and counts the rest", () => {
    const content = ["1", "2", "3", "4", "5"].join("\n");
    const preview = writePreview(args("a.txt", content), 2);
    expect(preview?.previewLines).toEqual(["1", "2"]);
    expect(preview?.hiddenLines).toBe(3);
  });

  it("handles CRLF line ends", () => {
    expect(writePreview(args("a.txt", "x\r\ny"))?.lines).toBe(2);
  });

  it("returns null when the path or the content is missing or not text", () => {
    expect(writePreview(args("a.txt", 5))).toBeNull();
    expect(writePreview(args(7, "x"))).toBeNull();
    expect(writePreview(JSON.stringify({ path: "a.txt" }))).toBeNull();
    expect(writePreview("not json")).toBeNull();
  });
});

describe("writeSizeText", () => {
  it("names the characters and the lines", () => {
    expect(writeSizeText({ characters: 1204, lines: 40 })).toBe(
      "Writes 1,204 characters in 40 lines.",
    );
  });

  it("uses the singular for one line", () => {
    expect(writeSizeText({ characters: 3, lines: 1 })).toBe("Writes 3 characters in 1 line.");
  });
});

describe("writePreviewText", () => {
  it("shows the lines as they are when none are left out", () => {
    expect(writePreviewText({ previewLines: ["a", "b"], hiddenLines: 0 })).toBe("a\nb");
  });

  it("adds a count of the lines left out", () => {
    expect(writePreviewText({ previewLines: ["a"], hiddenLines: 4 })).toBe("a\n… 4 more lines");
  });
});
